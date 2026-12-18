import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Identifies this build, so two online players can tell when one of them
// is running a cached older version. Render sets RENDER_GIT_COMMIT.
const BUILD_ID = (process.env.RENDER_GIT_COMMIT || `local-${Date.now().toString(36)}`).slice(0, 12)
const BUILD_TIME = Date.now()

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID),
    __APP_BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
})
