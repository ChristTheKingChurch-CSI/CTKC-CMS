// Ant Design 5 needs this on React 19, or its pop-ups (confirm dialogs, message toasts) never appear.
import '@ant-design/v5-patch-for-react-19'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
// Fonts and icons are bundled so the app works without internet.
import '@fontsource/inter/400.css'
import '@fontsource/inter/400-italic.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import 'material-symbols/outlined.css'
import './index.css'
// Must stay after index.css: it used to be injected after it by the Tailwind CDN script.
import './styles/tailwind-base.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
