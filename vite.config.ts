import { defineConfig } from 'vite'

export default defineConfig({
  base: './', // 相對路徑：本機 dev server、GitHub Pages、Firebase Hosting 都能用
  server: { host: true, port: 5173 },
  build: { target: 'esnext' },
})
