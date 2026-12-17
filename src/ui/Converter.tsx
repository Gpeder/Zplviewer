import { useEffect, useRef } from 'react'
import { LINGUAGENS, type Linguagem } from '../motor'

export function Converter({
  de,
  pode,
  aberto,
  aoAbrir,
  aoEscolher,
}: {
  de: Linguagem
  pode: boolean
  aberto: boolean
  aoAbrir: (v: boolean) => void
  aoEscolher: (l: Linguagem) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      if (ref.current?.offsetParent && !ref.current.contains(e.target as Node)) aoAbrir(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoAbrir(false)
    addEventListener('pointerdown', fora)
    addEventListener('keydown', esc)
    return () => {
      removeEventListener('pointerdown', fora)
      removeEventListener('keydown', esc)
    }
  }, [aberto])
  return (
    <div ref={ref} className="relative">
      <button
        className="botao"
        aria-expanded={aberto}
        disabled={!pode}
        onClick={() => aoAbrir(!aberto)}
        title="Passa a etiqueta pra outra linguagem"
      >
        Converter
      </button>
      {aberto && (
        <div className="absolute top-full left-0 z-30 mt-1 flex w-44 flex-col gap-2 rounded border border-linha bg-fundo p-3 text-tinta shadow-lg">
          <span className="text-[14px] text-suave">De {de.toUpperCase()} para</span>
          {LINGUAGENS.filter(l => l !== de).map(l => (
            <button key={l} className="botao forte" onClick={() => aoEscolher(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
