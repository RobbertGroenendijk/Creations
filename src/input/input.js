// Shared input state: keyboard + on-screen joystick.
export const input = {
  keys: new Set(),
  joy: { x: 0, y: 0 },
}

let listening = false
export function listenKeyboard() {
  if (listening) return
  listening = true
  window.addEventListener('keydown', (e) => input.keys.add(e.code))
  window.addEventListener('keyup', (e) => input.keys.delete(e.code))
  window.addEventListener('blur', () => input.keys.clear())
}

const has = (...codes) => codes.some((c) => input.keys.has(c))

// x = right, y = forward (both -1..1), run = sprint
export function readMove() {
  let x = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0)
  let y = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0)
  x += input.joy.x
  y += input.joy.y
  const len = Math.hypot(x, y)
  if (len > 1) { x /= len; y /= len }
  const joyLen = Math.hypot(input.joy.x, input.joy.y)
  const run = has('ShiftLeft', 'ShiftRight') || joyLen > 0.92
  return { x, y, run }
}
