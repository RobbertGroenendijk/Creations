import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useFBX } from '@react-three/drei'
import {
  AnimationMixer, Box3, Color, DoubleSide, Group, LoopOnce,
  MeshPhysicalMaterial, Vector3,
} from 'three'
import { player } from './playerState.js'
import { listenKeyboard, readMove } from '../input/input.js'

export const MODEL_URL = `${import.meta.env.BASE_URL}models/character.fbx`
const HEIGHT = 2.04 // metres

// Click-to-move: run when the target is far, walk when it's near.
const RUN_DISTANCE = 5 // start running if the target is further than this (m)
const WALK_DISTANCE = 3 // drop back to a walk when closer than this (m)
const STOP_DISTANCE = 0.06
const ARRIVE_GAIN = 2.2 // slows down smoothly over the last metre or so

const WALK_SPEED = 1.7
const RUN_SPEED = 3.8
const WALK_STRIDE = 1.15 // metres per full walk cycle
const RUN_STRIDE = 1.9
const UP = new Vector3(0, 1, 0)
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const damp = (k, dt) => 1 - Math.exp(-k * dt)

function makeMaterials() {
  return {
    Clay: new MeshPhysicalMaterial({
      color: '#14b478', roughness: 0.72, sheen: 1,
      sheenColor: new Color('#9dffd0'), sheenRoughness: 0.45, side: DoubleSide,
    }),
    EyeWhite: new MeshPhysicalMaterial({ color: '#e9ecef', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }),
    Pupil: new MeshPhysicalMaterial({ color: '#24323d', roughness: 0.2, clearcoat: 1 }),
  }
}

function setupModel(fbx) {
  const model = fbx
  const mats = makeMaterials()
  const pick = (m) => mats[Object.keys(mats).find((k) => m?.name?.includes(k)) ?? 'Clay']

  model.traverse((o) => {
    if (!o.isMesh) return
    o.material = Array.isArray(o.material) ? o.material.map(pick) : pick(o.material)
    o.castShadow = true
    o.receiveShadow = true
    o.frustumCulled = false
  })

  // Normalise size and put feet on y = 0, whatever units the FBX came in.
  model.updateMatrixWorld(true)
  let box = new Box3().setFromObject(model)
  model.scale.multiplyScalar(HEIGHT / (box.max.y - box.min.y))
  model.updateMatrixWorld(true)
  box = new Box3().setFromObject(model)
  model.position.y -= box.min.y

  const holder = new Group()
  holder.add(model)

  // Animation clips from the FBX takes (named like "Armature|Walk")
  const mixer = new AnimationMixer(model)
  const clip = (name) => fbx.animations.find((c) => c.name.split('|').pop() === name)
  const isLid = (t) => /lid_[LR]/.test(t.name)
  const body = (c) => { c.tracks = c.tracks.filter((t) => !isLid(t)); return c }
  const lids = (c) => { c.tracks = c.tracks.filter(isLid); return c }

  const actions = {
    idle: mixer.clipAction(body(clip('Idle'))),
    walk: mixer.clipAction(body(clip('Walk'))),
    run: mixer.clipAction(body(clip('Run'))),
    blink: mixer.clipAction(lids(clip('Blink'))),
  }
  actions.idle.play()
  for (const a of [actions.walk, actions.run]) {
    a.timeScale = 0 // time is driven manually so feet match ground speed
    a.setEffectiveWeight(0)
    a.play()
  }
  actions.blink.setLoop(LoopOnce, 1)

  return { holder, mixer, actions }
}

export default function Character() {
  const fbx = useFBX(MODEL_URL)
  const rig = useMemo(() => setupModel(fbx), [fbx])
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)

  const st = useRef({
    vel: new Vector3(), yaw: 0, running: false, to: new Vector3(), cycle: 0, nextBlink: 2,
    fwd: new Vector3(), right: new Vector3(), wish: new Vector3(), delta: new Vector3(),
  }).current

  useEffect(() => listenKeyboard(), [])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const t = state.clock.elapsedTime
    const root = rig.holder
    const { actions } = rig

    // Keyboard (desktop extra) overrides click-to-move
    const { x, y, run } = readMove()
    const manual = Math.hypot(x, y) > 0.01
    st.wish.set(0, 0, 0)
    if (manual) {
      player.hasTarget = false
      camera.getWorldDirection(st.fwd)
      st.fwd.y = 0
      st.fwd.normalize()
      st.right.crossVectors(st.fwd, UP).normalize()
      st.wish.addScaledVector(st.fwd, y).addScaledVector(st.right, x)
      const mag = Math.min(1, st.wish.length())
      if (mag > 0.001) st.wish.normalize()
      st.wish.multiplyScalar(mag * (run ? RUN_SPEED : WALK_SPEED))
    } else if (player.hasTarget) {
      st.to.subVectors(player.target, root.position)
      st.to.y = 0
      const dist = st.to.length()
      if (dist < STOP_DISTANCE) {
        player.hasTarget = false
        st.running = false
      } else {
        if (dist > RUN_DISTANCE) st.running = true
        else if (dist < WALK_DISTANCE) st.running = false
        const cruise = st.running ? RUN_SPEED : WALK_SPEED
        st.wish.copy(st.to).divideScalar(dist).multiplyScalar(Math.min(cruise, dist * ARRIVE_GAIN))
      }
    }
    st.vel.lerp(st.wish, damp(8, dt))
    const speed = st.vel.length()

    st.delta.copy(st.vel).multiplyScalar(dt)
    root.position.add(st.delta)

    if (speed > 0.05) {
      const target = Math.atan2(st.vel.x, st.vel.z)
      let diff = target - st.yaw
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      st.yaw += diff * damp(10, dt)
      root.rotation.y = st.yaw
    }

    // Blend Idle / Walk / Run by speed and keep walk+run phase-locked
    const walk = clamp01(speed / WALK_SPEED)
    const runAmt = clamp01((speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED))
    const stride = WALK_STRIDE + (RUN_STRIDE - WALK_STRIDE) * runAmt
    st.cycle = (st.cycle + (speed / stride) * dt) % 1
    actions.idle.setEffectiveWeight(1 - walk)
    actions.walk.setEffectiveWeight(walk * (1 - runAmt))
    actions.run.setEffectiveWeight(walk * runAmt)
    actions.walk.time = st.cycle * actions.walk.getClip().duration
    actions.run.time = st.cycle * actions.run.getClip().duration

    if (t > st.nextBlink) {
      actions.blink.reset().play()
      st.nextBlink = t + 2.5 + Math.random() * 3
    }

    rig.mixer.update(dt)

    // Camera follows
    player.position.copy(root.position)
    camera.position.add(st.delta)
    if (controls) controls.target.set(root.position.x, root.position.y + 1.2, root.position.z)
  })

  return <primitive object={rig.holder} />
}

useFBX.preload(MODEL_URL)
