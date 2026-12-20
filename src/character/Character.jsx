import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useFBX } from '@react-three/drei'
import {
  AnimationMixer, Box3, Color, DoubleSide, Group, LoopOnce, LoopRepeat,
  MeshPhysicalMaterial, Vector3,
} from 'three'
import { player } from './playerState.js'
import { listenKeyboard, readMove } from '../input/input.js'
import Effects from '../fx/Effects.jsx'
import { playFart, playWhistle } from '../audio/sounds.js'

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

// One-shot "special" animations layered over Idle/Walk/Run.
const SPECIAL = {
  Fart: { repeat: 1 },
  Yawn: { repeat: 1 },
  Whistle: { repeat: 1 },
  Dance: { repeat: 2 },
}
const IDLE_SPECIALS = ['Yawn', 'Whistle', 'Dance']
const IDLE_WAIT = [5, 11] // seconds standing still before an idle animation (random in range)
const FADE = 0.3
const FART_AT = 0.8 // s into the Fart clip when the puff happens
const BUTT = new Vector3(0, 0.78, -0.34) // character-local
const MOUTH = new Vector3(0, 1.64, 0.3)
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const damp = (k, dt) => 1 - Math.exp(-k * dt)

function makeMaterials() {
  return {
    Clay: new MeshPhysicalMaterial({
      color: '#14b478', roughness: 0.72, sheen: 1,
      sheenColor: new Color('#9dffd0'), sheenRoughness: 0.45, side: DoubleSide,
      vertexColors: true, // dark inside the mouth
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

  // Specials keep their own eyelid + face tracks (yawn closes the eyes, fart squints...)
  const specials = {}
  for (const [name, cfg] of Object.entries(SPECIAL)) {
    const c = clip(name)
    if (!c) continue
    const a = mixer.clipAction(c)
    a.setLoop(cfg.repeat > 1 ? LoopRepeat : LoopOnce, cfg.repeat)
    a.clampWhenFinished = true
    specials[name] = { action: a, total: c.duration * cfg.repeat }
  }

  return { holder, mixer, actions, specials }
}

export default function Character() {
  const fbx = useFBX(MODEL_URL)
  const rig = useMemo(() => setupModel(fbx), [fbx])
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)

  const st = useRef({
    vel: new Vector3(), yaw: 0, running: false, to: new Vector3(), cycle: 0, nextBlink: 2,
    special: null, specialW: 0, stillFor: 0, idleWait: 6, lastIdle: null, tmp: new Vector3(), tmp2: new Vector3(),
    fwd: new Vector3(), right: new Vector3(), wish: new Vector3(), delta: new Vector3(),
  }).current

  const fx = useRef()

  const startSpecial = (name) => {
    const sp = rig.specials[name]
    if (!sp) return
    if (st.special && st.special.name !== name) st.special.sp.action.fadeOut(0.15)
    sp.action.reset()
    sp.action.setEffectiveWeight(1)
    sp.action.play()
    st.special = { name, sp, elapsed: 0, ending: false, fx: { puffed: false, notes: 0, whistled: false } }
  }

  useEffect(() => listenKeyboard(), [])
  // test / console hook: window.creations.play('Dance')
  useEffect(() => {
    window.creations = { play: (n) => startSpecial(n), names: Object.keys(rig.specials) }
  }, [rig])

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
    const wantsMove = st.wish.lengthSq() > 1e-4
    // moving cancels a special (a fart is allowed to finish its puff first)
    const fartHolding = st.special?.name === 'Fart' && !st.special.fx.puffed
    if (st.special && wantsMove && !fartHolding) st.special.ending = true
    if (fartHolding) st.wish.set(0, 0, 0)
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
    // Special animation layer
    const sp = st.special
    if (sp) {
      sp.elapsed += dt
      if (sp.elapsed > sp.sp.total - FADE) sp.ending = true
      if (sp.ending && st.specialW < 0.02) {
        sp.sp.action.stop()
        st.special = null
      }
    }
    st.specialW += ((st.special && !st.special.ending ? 1 : 0) - st.specialW) * damp(1 / FADE * 3, dt)
    const base = 1 - st.specialW
    actions.idle.setEffectiveWeight((1 - walk) * base)
    actions.walk.setEffectiveWeight(walk * (1 - runAmt) * base)
    actions.run.setEffectiveWeight(walk * runAmt * base)
    if (st.special) st.special.sp.action.setEffectiveWeight(st.specialW)
    actions.walk.time = st.cycle * actions.walk.getClip().duration
    actions.run.time = st.cycle * actions.run.getClip().duration

    // Random idle animations after standing still for a while
    if (speed < 0.05 && !wantsMove && !st.special) {
      st.stillFor += dt
      if (st.stillFor > st.idleWait) {
        const pool = IDLE_SPECIALS.filter((n) => n !== st.lastIdle && rig.specials[n])
        const pick = pool[Math.floor(Math.random() * pool.length)]
        st.lastIdle = pick
        startSpecial(pick)
        st.stillFor = 0
        st.idleWait = IDLE_WAIT[0] + Math.random() * (IDLE_WAIT[1] - IDLE_WAIT[0])
      }
    } else if (!st.special) {
      st.stillFor = 0
    }

    // Effects + sounds timed to the clips
    if (st.special && !st.special.ending) {
      const s2 = st.special
      if (s2.name === 'Fart' && !s2.fx.puffed && s2.elapsed > FART_AT) {
        s2.fx.puffed = true
        root.localToWorld(st.tmp.copy(BUTT))
        st.tmp2.set(0, 0, -1).applyQuaternion(root.quaternion)
        fx.current?.puff(st.tmp, st.tmp2)
        playFart()
      }
      if (s2.name === 'Whistle') {
        if (!s2.fx.whistled && s2.elapsed > 0.5) { s2.fx.whistled = true; playWhistle() }
        const n = Math.floor((s2.elapsed - 0.6) / 0.45)
        if (s2.elapsed > 0.6 && s2.elapsed < s2.sp.total - 0.6 && n >= s2.fx.notes) {
          s2.fx.notes = n + 1
          root.localToWorld(st.tmp.copy(MOUTH))
          fx.current?.note(st.tmp, n % 2 ? 1 : -1)
        }
      }
    }

    rig.mixer.update(dt)

    // Camera follows
    player.position.copy(root.position)
    camera.position.add(st.delta)
    if (controls) controls.target.set(root.position.x, root.position.y + 1.2, root.position.z)
  })

  const onHover = (on) => { document.body.style.cursor = on ? 'pointer' : '' }
  return (
    <>
      <primitive object={rig.holder}>
        {/* invisible, generous hit area: tap the character to make it fart */}
        <mesh
          position={[0, 1.02, 0]}
          onClick={(e) => {
            if (e.delta > 8) return
            e.stopPropagation()
            player.hasTarget = false
            startSpecial('Fart')
          }}
          onPointerOver={() => onHover(true)}
          onPointerOut={() => onHover(false)}
        >
          <capsuleGeometry args={[0.42, 1.25, 4, 12]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      </primitive>
      <Effects ref={fx} />
    </>
  )
}

useFBX.preload(MODEL_URL)
