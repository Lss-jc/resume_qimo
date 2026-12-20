import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 开发时 /api 请求转发到后端 3000 端口，生产构建后走同源，无需改动
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
})
