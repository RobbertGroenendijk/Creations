import * as THREE from 'three'

// Procedurally builds the green clay character as skinned meshes on a bone skeleton.
// Faces +Z. Feet rest on y = 0. About 2 m tall.

export const DIMS = {
  armUpper: 0.3,
  armLower: 0.28,
  legUpper: 0.34,
  legLower: 0.34,
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function setSkin(geo, fn) {
  const pos = geo.attributes.position
  const index = new Uint16Array(pos.count * 4)
  const weight = new Float32Array(pos.count * 4)
  for (let i = 0; i < pos.count; i++) {
    const pairs = fn(pos.getX(i), pos.getY(i), pos.getZ(i))
    pairs.forEach(([bi, w], k) => {
      index[i * 4 + k] = bi
      weight[i * 4 + k] = w
    })
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4))
}

export function buildCharacter() {
  const root = new THREE.Group()
  root.name = 'Character'

  const clay = new THREE.MeshPhysicalMaterial({
    color: '#14b478',
    roughness: 0.72,
    sheen: 1,
    sheenColor: new THREE.Color('#9dffd0'),
    sheenRoughness: 0.45,
  })
  const eyeWhite = new THREE.MeshPhysicalMaterial({ color: '#e9ecef', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 })
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: '#24323d', roughness: 0.2, clearcoat: 1 })

  // ---------- Skeleton ----------
  const b = {}
  const bone = (name, parent, x, y, z) => {
    const o = new THREE.Bone()
    o.name = name
    o.position.set(x, y, z)
    if (parent) parent.add(o)
    b[name] = o
    return o
  }
  bone('hips', null, 0, 0.85, 0)
  bone('spine', b.hips, 0, 0.25, 0)
  bone('chest', b.spine, 0, 0.3, 0)
  bone('head', b.chest, 0, 0.25, 0)
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    bone('upperArm' + s, b.chest, 0.245 * sx, 0.08, 0)
    bone('foreArm' + s, b['upperArm' + s], 0, -DIMS.armUpper, 0)
    bone('hand' + s, b['foreArm' + s], 0, -DIMS.armLower, 0)
    bone('thigh' + s, b.hips, 0.14 * sx, -0.08, 0)
    bone('shin' + s, b['thigh' + s], 0, -DIMS.legUpper, 0)
    bone('foot' + s, b['shin' + s], 0, -DIMS.legLower, 0)
    b['upperArm' + s].rotation.z = 0.32 * sx // relaxed A-pose
  }
  root.add(b.hips)
  root.updateMatrixWorld(true)

  const boneList = Object.values(b)
  for (const o of boneList) {
    o.userData.restPos = o.position.clone()
    o.userData.restRot = o.rotation.clone()
  }
  const skeleton = new THREE.Skeleton(boneList)
  const idx = (n) => boneList.indexOf(b[n])

  const skinned = []
  const addSkinned = (geo) => {
    const m = new THREE.SkinnedMesh(geo, clay)
    root.add(m)
    skinned.push(m)
    return m
  }

  // ---------- Body (one lathe from bottom to head) ----------
  const profile = [
    [0.0, 0.6], [0.18, 0.625], [0.29, 0.7], [0.32, 0.84], [0.315, 1.02],
    [0.295, 1.28], [0.27, 1.5], [0.285, 1.7], [0.27, 1.86], [0.2, 1.97],
    [0.1, 2.025], [0.0, 2.04],
  ].map(([x, y]) => new THREE.Vector3(x, y, 0))
  const curve = new THREE.CatmullRomCurve3(profile, false, 'centripetal')
  const lathePts = curve.getPoints(90).map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y))
  const bodyGeo = new THREE.LatheGeometry(lathePts, 56)
  const chain = [['hips', 0.85], ['spine', 1.1], ['chest', 1.4], ['head', 1.65]]
  setSkin(bodyGeo, (x, y) => {
    if (y <= chain[0][1]) return [[idx('hips'), 1]]
    for (let i = 0; i < chain.length - 1; i++) {
      const [n0, h0] = chain[i]
      const [n1, h1] = chain[i + 1]
      if (y <= h1) {
        const t = smooth(h0, h1, y)
        return [[idx(n0), 1 - t], [idx(n1), t]]
      }
    }
    return [[idx('head'), 1]]
  })
  addSkinned(bodyGeo)

  // ---------- Limbs (noodle tubes, two bones each) ----------
  const limb = (top, mid, l1, l2, radius, extraTop) => {
    const total = l1 + l2 + extraTop
    const g = new THREE.CylinderGeometry(radius * 0.92, radius, total, 16, 48, true)
    g.translate(0, extraTop - total / 2, 0)
    setSkin(g, (x, y) => {
      const w = smooth(l1 - 0.08, l1 + 0.08, -y)
      return [[idx(top), 1 - w], [idx(mid), w]]
    })
    g.applyMatrix4(b[top].matrixWorld)
    return addSkinned(g)
  }
  for (const s of ['L', 'R']) {
    limb('upperArm' + s, 'foreArm' + s, DIMS.armUpper, DIMS.armLower, 0.05, 0.06)
    limb('thigh' + s, 'shin' + s, DIMS.legUpper, DIMS.legLower, 0.065, 0.12)
  }

  for (const m of skinned) m.bind(skeleton)

  // ---------- Rigid parts riding on bones ----------
  const rigid = (geo, mat, parent, pos, scale = [1, 1, 1], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(...pos)
    m.scale.set(...scale)
    m.rotation.set(...rot)
    parent.add(m)
    return m
  }
  const ball = new THREE.SphereGeometry(1, 32, 20)
  const extras = { lids: [] }
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    // mitten hand + thumb
    rigid(ball, clay, b['hand' + s], [0, -0.03, 0], [0.07, 0.085, 0.055])
    rigid(ball, clay, b['hand' + s], [-0.045 * sx, 0.0, 0.03], [0.028, 0.04, 0.028], [0, 0, 0.6 * sx])
    // flat foot
    rigid(ball, clay, b['foot' + s], [0, -0.04, 0.055], [0.085, 0.05, 0.155])
    // eye + pupil + sleepy lid
    const eye = rigid(ball, eyeWhite, b.head, [0.105 * sx, 0.16, 0.225], [0.088, 0.088, 0.088])
    eye.rotation.y = 0.18 * sx
    rigid(ball, pupilMat, b.head, [0.105 * sx + 0.014 * sx, 0.152, 0.305], [0.036, 0.036, 0.018])
    const lidGeo = new THREE.SphereGeometry(0.095, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.42)
    const lid = rigid(lidGeo, clay, b.head, [0.105 * sx, 0.16, 0.225], [1, 1, 1], [0.45, 0.18 * sx, 0])
    lid.material = clay.clone()
    lid.material.side = THREE.DoubleSide
    lid.userData.restX = 0.45
    extras.lids.push(lid)
  }
  // soft brow ridge
  rigid(ball, clay, b.head, [0, 0.265, 0.19], [0.18, 0.035, 0.07], [0.25, 0, 0])

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true
      o.receiveShadow = true
      o.frustumCulled = false
    }
  })

  return { root, bones: b, skeleton, extras }
}
