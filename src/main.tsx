import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { store } from './app/store'
import { lintSnapshot } from './shared/lint'

// Read-only handle for scripts that drive the inspector, such as the leaderboard scanner in scripts/scan-sites.mjs.
Object.assign(window, {
  webmcpInspector: {
    state: () => {
      const { status, error, extension, snapshot } = store.getState()
      return { status, error, extension, snapshot }
    },
    report: () => lintSnapshot(store.getState().snapshot),
  },
})

createRoot(document.getElementById('root')!).render(<App />)
