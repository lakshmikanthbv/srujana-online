import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 3000,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      assetsDir: 'assets',
      // Optimized build configuration for Amplify
      rollupOptions: {
        output: {
          // Basic chunk splitting for better caching
          manualChunks: {
            vendor: ['react', 'react-dom'],
            router: ['react-router-dom'],
          },
          // Clean asset naming for Amplify
          assetFileNames: 'assets/[name]-[hash][extname]',
          chunkFileNames: 'assets/[name]-[hash].js',
          entryFileNames: 'assets/[name]-[hash].js',
        }
      },
      // Production minification
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true,
          drop_debugger: true,
        }
      },
      // Amplify-friendly chunk size
      chunkSizeWarningLimit: 1000,
      // Target modern browsers
      target: 'es2020'
    },
    // Optimized for Amplify hosting
    base: '/',
    publicDir: 'public',
    envPrefix: 'VITE_',
    
    // Production-focused definitions
    define: {
      __PROD__: true,
    },
    
    // Preview server configuration
    preview: {
      port: 4173,
      host: true
    }
  }
})