import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import World from './world/World.jsx'
import Character from './character/Character.jsx'
import Joystick from './ui/Joystick.jsx'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

export default function App() {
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
      {isTouch ? (
        <Joystick />
      ) : (
        <div className="hint">WASD / arrows to walk · Shift to run · drag to orbit</div>
      )}
    </div>
  )
}
