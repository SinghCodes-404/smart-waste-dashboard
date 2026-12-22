import { createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')).render(<App />)
