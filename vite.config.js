import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_PUBLIC_BASE_PATH || '/cfp-money/',

  resolve: {
    alias: [
      {
        // Opcionais do jsPDF que o app não usa: sem isto, todos os baixam no precache.
        find: /^(canvg|dompurify|html2canvas)$/,
        replacement: fileURLToPath(new URL('./src/utils/unusedPdfRenderer.js', import.meta.url)),
      },
    ],
  },

  build: {
    outDir: 'dist',
    sourcemap: false,

    modulePreload: {
      resolveDependencies: (_filename, dependencies, context) => {
        if (context.hostType !== 'html') return dependencies

        return dependencies.filter((dependency) => !dependency.includes('charts-'))
      },
    },

    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'firebase',
              test: /[\\/]node_modules[\\/](?:@firebase|firebase)[\\/]/,
            },
            {
              name: 'charts',
              test: /[\\/]node_modules[\\/]recharts[\\/]/,
            },
            {
              name: 'motion',
              test: /[\\/]node_modules[\\/]framer-motion[\\/]/,
            },
          ],
        },
      },
    },
  },

  test: {
    include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}', 'worker/read-api/**/*.test.js'],
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    globals: true,
    css: true,
  },
})
