import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
  // Use '/' in dev so localhost:5173/my-performance works; keep base path for production (Aptitude)
  base: process.env.NODE_ENV === 'development' ? '/' : '/CSE442/2026-Spring/cse-442b/',
})

