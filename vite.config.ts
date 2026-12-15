import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build` gera a pasta normal; `npm run build:unico` gera um .html só
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), ...(mode === 'unico' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'unico' ? 'dist-unico' : 'dist', chunkSizeWarningLimit: 3000 },
}))
