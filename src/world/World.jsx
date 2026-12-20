import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Grid } from '@react-three/drei'
import { player } from '../character/playerState.js'

function Sun() {
  const ref = useRef()
  useFrame(() => {
    const l = ref.current
    const p = player.position
    l.position.set(p.x + 4, p.y + 9, p.z + 4)
    l.target.position.copy(p)
    l.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      ref={ref}
      castShadow
      intensity={2.4}
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-6}
      shadow-camera-right={6}
      shadow-camera-top={6}
      shadow-camera-bottom={-6}
      shadow-camera-near={1}
      shadow-camera-far={30}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
    />
  )
}

export default function World() {
  return (
    <>
      <color attach="background" args={['#1c1f25']} />
      <fog attach="fog" args={['#1c1f25', 25, 70]} />
      <hemisphereLight args={['#dfefff', '#30343b', 1.1]} />
      <Sun />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#353a42" roughness={1} />
      </mesh>
      <Grid
        position={[0, 0.003, 0]}
        infiniteGrid
        cellSize={1}
        cellThickness={0.6}
        cellColor="#454b55"
        sectionSize={5}
        sectionThickness={1.1}
        sectionColor="#5f6773"
        fadeDistance={55}
        fadeStrength={1.5}
      />
    </>
  )
}
