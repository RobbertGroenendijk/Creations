import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture, Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three'

// World-space particle effects: fart puffs and whistled music notes.
function noteTexture(char) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.font = 'bold 100px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#ffffff'
  g.fillText(char, 64, 70)
  return new CanvasTexture(c)
}

const Effects = forwardRef(function Effects(_, ref) {
  const root = useRef()
  const parts = useRef([]).current
  const assets = useMemo(() => ({
    puffGeo: new SphereGeometry(1, 16, 12),
    puffColors: ['#cfd08a', '#b9c46e', '#d8cf9c'].map((c) => new Color(c)),
    notes: [noteTexture('♪'), noteTexture('♫')],
  }), [])

  useImperativeHandle(ref, () => ({
    puff(origin, backward) {
      for (let i = 0; i < 14; i++) {
        const mat = new MeshStandardMaterial({
          color: assets.puffColors[i % 3], transparent: true, opacity: 0.8, roughness: 1, depthWrite: false,
        })
        const m = new Mesh(assets.puffGeo, mat)
        m.position.copy(origin).add(new Vector3((Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.15))
        const vel = backward.clone().multiplyScalar(0.6 + Math.random() * 0.8)
          .add(new Vector3((Math.random() - 0.5) * 1.6, 0.25 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6))
        root.current.add(m)
        parts.push({ obj: m, vel, age: -i * 0.03, life: 1.4 + Math.random() * 0.6, kind: 'puff', size: 0.08 + Math.random() * 0.08 })
      }
    },
    note(origin, side) {
      const tex = assets.notes[Math.random() < 0.5 ? 0 : 1]
      const s = new Sprite(new SpriteMaterial({ map: tex, color: '#e9fff4', transparent: true, depthWrite: false }))
      s.position.copy(origin)
      s.scale.setScalar(0.001)
      root.current.add(s)
      parts.push({ obj: s, vel: new Vector3(side * (0.15 + Math.random() * 0.2), 0.45 + Math.random() * 0.2, 0.05), age: 0, life: 1.8, kind: 'note', phase: Math.random() * 6 })
    },
  }), [assets, parts])

  useFrame((_, dt) => {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]
      p.age += dt
      if (p.age < 0) { p.obj.visible = false; continue }
      p.obj.visible = true
      const k = p.age / p.life
      if (k >= 1) {
        root.current.remove(p.obj)
        p.obj.material.dispose()
        parts.splice(i, 1)
        continue
      }
      p.obj.position.addScaledVector(p.vel, dt)
      if (p.kind === 'puff') {
        p.vel.multiplyScalar(1 - 1.8 * dt)
        p.obj.scale.setScalar(p.size * (1 + 4.5 * Math.sqrt(k)))
        p.obj.material.opacity = 0.8 * (1 - k)
      } else {
        p.obj.position.x += Math.sin(p.age * 5 + p.phase) * 0.004
        p.obj.scale.setScalar(0.26 * Math.min(1, p.age / 0.2))
        p.obj.material.opacity = 1 - k * k
      }
    }
  })

  return <group ref={root} />
})

export default Effects
