import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: { 'gomnium-vue': 'src/index.ts', core: 'src/core.ts' },
      formats: ['es'], fileName: (_format, entry) => entry + '.js', cssFileName: 'gomnium-vue'
    },
    rollupOptions: { external: id => id === 'vue' || /^vuetify(?:\/|$)/.test(id) }
  }
})
