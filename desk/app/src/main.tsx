import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/source-serif-4/opsz.css'
import '@fontsource-variable/source-serif-4/opsz-italic.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './styles.css'
import { App } from './App'
// the studio's night sky: one file for both, so they never drift apart
import '../../../space.js'

createRoot(document.getElementById('root')!).render(<App />)
