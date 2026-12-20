import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Grid } from '@react-three/drei'
import { player, setMoveTarget } from '../character/playerState.js'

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

function TargetMarker() {
  const ring = useRef()
  const dot = useRef()
  useFrame(() => {
    const visible = player.hasTarget
    ring.current.visible = dot.current.visible = visible
    if (!visible) return
    const age = (performance.now() - player.targetSetAt) / 1000
    const pop = Math.min(1, age / 0.25)
    const pulse = 1 + 0.12 * Math.sin(age * 6)
    ring.current.position.set(player.target.x, 0.01, player.target.z)
    dot.current.position.copy(ring.current.position)
    ring.current.scale.setScalar((0.4 + 0.6 * pop) * pulse)
    ring.current.material.opacity = 0.9 * pop
  })
  return (
    <>
      <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.28, 0.36, 48]} />
        <meshBasicMaterial color="#9dffd0" transparent depthWrite={false} />
      </mesh>
      <mesh ref={dot} rotation-x={-Math.PI / 2} visible={false}>
        <circleGeometry args={[0.07, 24]} />
        <meshBasicMaterial color="#9dffd0" transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </>
  )
}

export default function World() {
  return (
    <>
      <color attach="background" args={['#1c1f25']} />
      <fog attach="fog" args={['#1c1f25', 25, 70]} />
      <hemisphereLight args={['#dfefff', '#30343b', 1.1]} />
      <Sun />
      <TargetMarker />
      <mesh
        rotation-x={-Math.PI / 2}
        receiveShadow
        onClick={(e) => {
          if (e.delta > 8) return // was a camera drag, not a click
          e.stopPropagation()
          setMoveTarget(e.point)
        }}
      >
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#353a42" roughness={1} />
      </mesh>
      <Grid
        position={[0, 0.003, 0]}
        infiniteGrid
        followCamera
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
