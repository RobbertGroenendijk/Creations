import { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import World from './world/World.jsx'
import Character from './character/Character.jsx'
import { isMuted, setMuted } from './audio/sounds.js'

export default function App() {
  const [muted, setM] = useState(isMuted())
  return (
    <div className="app">
      <Canvas shadows camera={{ position: [0, 2.3, 5.5], fov: 50 }} dpr={[1, 2]}>
        <World />
        <Suspense fallback={null}>
          <Character />
        </Suspense>
        <OrbitControls
          makeDefault
          target={[0, 1.2, 0]}
          enablePan={false}
          enableDamping
          minDistance={2.5}
          maxDistance={14}
          maxPolarAngle={Math.PI * 0.47}
        />
      </Canvas>
      <div className="hint">Tap the ground to move · tap the character for a surprise</div>
      <button
        className="mute"
        aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
        onClick={() => { setMuted(!muted); setM(!muted) }}
      >
        {muted ? '🔇' : '🔊'}
      </button>
    </div>
  )
}
