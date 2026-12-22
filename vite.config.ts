import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves this repo from /portfolio/.
export default defineConfig({ base: '/portfolio/', plugins: [react()] })
