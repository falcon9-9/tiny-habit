import { defineConfig } from 'vite'

export default defineConfig({
  // GitHub Pages 项目页部署在 /tiny-habit/ 路径下
  base: process.env.GHPAGES ? '/tiny-habit/' : '/',
  server: {
    host: '0.0.0.0',
  },
  build: {
    target: 'es2022',
  },
})
