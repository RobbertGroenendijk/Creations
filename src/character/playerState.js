import { Vector3 } from 'three'

// Shared character state so the world, camera, marker and input can talk to it.
export const player = {
  position: new Vector3(),
  target: new Vector3(),
  hasTarget: false,
  targetSetAt: 0, // performance.now() of the last click, for the marker animation
}

export function setMoveTarget(point) {
  player.target.set(point.x, 0, point.z)
  player.hasTarget = true
  player.targetSetAt = performance.now()
}
