import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  // Relative URLs let the built writer live under tools/markdown/ on GitHub Pages.
  base: './',
  build: {
    // Keep the generated static site in the tracked toolbox directory.
    outDir: '../tools/markdown',
    emptyOutDir: true,
    // CodeMirror, Markdown sanitizing and local syntax highlighting ship in one
    // offline-first entry. Its raw size is intentional; gzip is around 370 KB.
    chunkSizeWarningLimit: 1100,
  },
})
