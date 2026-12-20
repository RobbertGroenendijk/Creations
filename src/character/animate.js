// Procedural walk / run / idle posing for the skeleton built in buildCharacter.js.
// phase: walk cycle angle (radians), walk: 0..1, run: 0..1, t: time (s), blink: 0..1

function pose(bone, x = 0, y = 0, z = 0) {
  const r = bone.userData.restRot
  bone.rotation.set(r.x + x, r.y + y, r.z + z)
}

export function animateCharacter(b, extras, { phase, walk, run, t, blink }) {
  const s = Math.sin(phase)
  const c = Math.cos(phase)
  const idle = 1 - walk
  const breathe = Math.sin(t * 2.2)

  // Legs
  const swing = 0.6 * walk + 0.28 * run
  const knee = 0.75 * walk + 0.5 * run
  const thighL = -swing * s
  const thighR = swing * s
  const shinL = knee * Math.max(0, c) + 0.06 * walk
  const shinR = knee * Math.max(0, -c) + 0.06 * walk
  pose(b.thighL, thighL - 0.12 * run)
  pose(b.thighR, thighR - 0.12 * run)
  pose(b.shinL, shinL + 0.1 * run)
  pose(b.shinR, shinR + 0.1 * run)
  pose(b.footL, -(thighL + shinL) * 0.7)
  pose(b.footR, -(thighR + shinR) * 0.7)

  // Hips & torso: bob, sway, twist, lean
  const rest = b.hips.userData.restPos
  b.hips.position.set(
    rest.x,
    rest.y + (0.025 * walk + 0.03 * run) * Math.cos(2 * phase) - 0.05 * run + 0.006 * breathe * idle,
    rest.z
  )
  pose(b.hips, 0, 0.1 * walk * s, 0.05 * walk * s)
  pose(b.spine, 0.06 * walk + 0.14 * run + 0.015 * breathe * idle, 0, -0.04 * walk * s)
  pose(b.chest, 0.01 * breathe * idle, -0.15 * walk * s, -0.02 * walk * s)
  pose(
    b.head,
    -(0.05 * walk + 0.12 * run) + 0.03 * Math.sin(t * 0.7) * idle,
    0.15 * Math.sin(t * 0.45) * idle,
    0.05 * walk * Math.sin(phase + 0.6) + 0.04 * Math.sin(t * 0.9) * idle
  )

  // Arms: floppy noodle swing opposite to legs
  const armSwing = 0.45 * walk + 0.45 * run
  const lagL = Math.sin(phase - 0.7)
  const lagR = Math.sin(phase + Math.PI - 0.7)
  pose(b.upperArmL, armSwing * s, 0, 0.04 * breathe * idle + 0.12 * run)
  pose(b.upperArmR, -armSwing * s, 0, -0.04 * breathe * idle - 0.12 * run)
  pose(b.foreArmL, -0.15 - (0.25 * walk + 0.7 * run) * (0.5 + 0.5 * lagL))
  pose(b.foreArmR, -0.15 - (0.25 * walk + 0.7 * run) * (0.5 + 0.5 * lagR))
  pose(b.handL, -0.1 * walk * lagL)
  pose(b.handR, -0.1 * walk * lagR)

  // Blink
  for (const lid of extras.lids) lid.rotation.x = lid.userData.restX + blink * 1.15
}
