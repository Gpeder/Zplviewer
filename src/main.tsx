import { createRoot } from 'react-dom/client'
import './estilo.css'
import { App } from './App'
import { carregarFontes } from './motor'

// as fontes precisam estar prontas antes de medir os textos
const abrir = () => createRoot(document.getElementById('root')!).render(<App />)
carregarFontes().then(abrir, abrir)
