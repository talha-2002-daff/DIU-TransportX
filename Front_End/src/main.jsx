import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/design-tokens.css'
import './styles/global.css'
import App from './App.jsx'
import './styles/design-foundation.css'
import './styles/dashboard-shell.css'
import './styles/dashboard-ui.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)