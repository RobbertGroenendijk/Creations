import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'

export default function SpinningBox(props) {
  const ref = useRef()
  const [hovered, setHovered] = useState(false)

  useFrame((_, delta) => {
    ref.current.rotation.x += delta * 0.5
    ref.current.rotation.y += delta * 0.8
  })

  return (
    <mesh
      {...props}
      ref={ref}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <boxGeometry args={[1.5, 1.5, 1.5]} />
      <meshStandardMaterial color={hovered ? '#ff6b6b' : '#4ecdc4'} metalness={0.3} roughness={0.4} />
    </mesh>
  )
}
