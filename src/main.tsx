import { createRoot } from 'react-dom/client'
import './estilo.css'
import { App } from './App'
import { carregarFontes } from './motor'

// Os textos são medidos com as fontes já carregadas.
const abrir = () => createRoot(document.getElementById('root')!).render(<App />)
carregarFontes().then(abrir, abrir)
