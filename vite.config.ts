
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const forecastTarget = process.env.VITE_FORECAST_API_TARGET || 'http://localhost:8000';

export default defineConfig({
  plugins: [react(), tailwindcss()],

  server: {
    host: '0.0.0.0',
    port: 3022,
    proxy: {
      '/api/forecast': {
        target: forecastTarget,
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:444',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:444',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:444',
        ws: true,
        changeOrigin: true,
      },
      '/indstream-api': {
        target: 'https://indstream.djalu.co.id',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/indstream-api/, ''),
      },
      '/sm-connect-api': {
        target: 'https://sm-connect.djalu.co.id',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/sm-connect-api/, ''),
      },
    },
  },

  preview: {
    host: '0.0.0.0',
    port: 3022,
    strictPort: true,
    allowedHosts: ['satupeta.djalu.co.id'],
    proxy: {
      '/api/forecast': {
        target: forecastTarget,
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:444',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:444',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:444',
        ws: true,
        changeOrigin: true,
      },
      '/indstream-api': {
        target: 'https://indstream.djalu.co.id',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/indstream-api/, ''),
      },
      '/sm-connect-api': {
        target: 'https://sm-connect.djalu.co.id',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/sm-connect-api/, ''),
      },
    },
  },
});
