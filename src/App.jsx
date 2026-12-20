import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment } from '@react-three/drei'
import SpinningBox from './components/SpinningBox.jsx'

export default function App() {
  return (
    <Canvas camera={{ position: [3, 2, 5], fov: 50 }} dpr={[1, 2]}>
      <color attach="background" args={['#111']} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 5, 5]} intensity={1.5} />
      <SpinningBox />
      <Environment preset="city" />
      <OrbitControls enableDamping />
    </Canvas>
  )
}
