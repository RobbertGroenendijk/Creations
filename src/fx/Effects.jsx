import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture, Sprite, SpriteMaterial, Vector3,
} from 'three'

// World-space particle effects: whistled music notes.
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
    notes: [noteTexture('♪'), noteTexture('♫')],
  }), [])

  useImperativeHandle(ref, () => ({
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
      p.obj.position.x += Math.sin(p.age * 5 + p.phase) * 0.004
      p.obj.scale.setScalar(0.26 * Math.min(1, p.age / 0.2))
      p.obj.material.opacity = 1 - k * k
    }
  })

  return <group ref={root} />
})

export default Effects
