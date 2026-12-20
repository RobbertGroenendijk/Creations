import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import SpinningBox from './components/SpinningBox.jsx'

export default function App() {
  return (
    <Canvas camera={{ position: [3, 2, 5], fov: 50 }} dpr={[1, 2]}>
      <color attach="background" args={['#111']} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={2} />
      <directionalLight position={[-4, -2, -3]} intensity={0.5} />
      <SpinningBox />
      <OrbitControls enableDamping />
    </Canvas>
  )
}
