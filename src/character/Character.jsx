import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { buildCharacter } from './buildCharacter.js'
import { animateCharacter } from './animate.js'
import { player } from './playerState.js'
import { listenKeyboard, readMove } from '../input/input.js'

const WALK_SPEED = 1.7
const RUN_SPEED = 3.8
const UP = new Vector3(0, 1, 0)
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const damp = (k, dt) => 1 - Math.exp(-k * dt)

export default function Character() {
  const rig = useMemo(() => buildCharacter(), [])
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)

  const st = useRef({
    vel: new Vector3(),
    yaw: 0,
    phase: 0,
    nextBlink: 2,
    blinkT: -1,
    fwd: new Vector3(),
    right: new Vector3(),
    wish: new Vector3(),
    delta: new Vector3(),
  }).current

  useEffect(() => listenKeyboard(), [])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const t = state.clock.elapsedTime
    const root = rig.root

    // Input relative to the camera
    const { x, y, run } = readMove()
    camera.getWorldDirection(st.fwd)
    st.fwd.y = 0
    st.fwd.normalize()
    st.right.crossVectors(st.fwd, UP).normalize()
    st.wish.set(0, 0, 0).addScaledVector(st.fwd, y).addScaledVector(st.right, x)
    const mag = Math.min(1, st.wish.length())
    if (mag > 0.001) st.wish.normalize()
    const targetSpeed = mag * (run ? RUN_SPEED : WALK_SPEED)

    st.wish.multiplyScalar(targetSpeed)
    st.vel.lerp(st.wish, damp(8, dt))
    const speed = st.vel.length()

    st.delta.copy(st.vel).multiplyScalar(dt)
    root.position.add(st.delta)

    // Face the direction of travel
    if (speed > 0.05) {
      const target = Math.atan2(st.vel.x, st.vel.z)
      let diff = target - st.yaw
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      st.yaw += diff * damp(10, dt)
      root.rotation.y = st.yaw
    }

    // Gait
    const walk = clamp01(speed / WALK_SPEED)
    const runAmt = clamp01((speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED))
    const stride = 1.15 + 0.75 * runAmt // metres per full cycle
    st.phase += (speed / stride) * Math.PI * 2 * dt

    // Blink
    if (t > st.nextBlink) { st.blinkT = 0; st.nextBlink = t + 2.5 + Math.random() * 3 }
    let blink = 0
    if (st.blinkT >= 0) {
      st.blinkT += dt
      blink = Math.sin(Math.min(1, st.blinkT / 0.16) * Math.PI)
      if (st.blinkT > 0.16) st.blinkT = -1
    }

    animateCharacter(rig.bones, rig.extras, { phase: st.phase, walk, run: runAmt, t, blink })

    // Camera follows
    player.position.copy(root.position)
    camera.position.add(st.delta)
    if (controls) controls.target.set(root.position.x, root.position.y + 1.2, root.position.z)
  })

  return <primitive object={rig.root} />
}
