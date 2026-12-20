import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base matches the GitHub Pages path: https://robbertgroenendijk.github.io/Creations/
export default defineConfig({
  plugins: [react()],
  base: '/Creations/',
})
