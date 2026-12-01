import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// 개발 중 /api, /uploads 요청은 Express 서버로 넘긴다.
// 기본은 내 PC의 4000번. 종환 님 EC2 서버를 쓰려면 .env 에 VITE_API_TARGET=http://EC2퍼블릭IP:4000
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_API_TARGET || 'http://localhost:4000';
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/uploads': { target, changeOrigin: true },
      },
    },
  };
});
