import { useEffect, useRef } from 'react'
import type { Aviso } from '../motor'

const ALT = 22

/** Editor com número de linha. Linha com problema fica marcada. */
export function Editor({ texto, aoMudar, linha, avisos, aoClicar }: {
  texto: string; aoMudar: (t: string) => void; linha: number | null; avisos: Aviso[]; aoClicar: (l: number) => void
}) {
  const area = useRef<HTMLTextAreaElement>(null), calha = useRef<HTMLDivElement>(null), faixa = useRef<HTMLDivElement>(null)
  const total = texto.split('\n').length
  const nivel = new Map<number, string>()
  for (const a of avisos) if (a.nivel !== 'info') for (const l of a.linhas ?? []) if (nivel.get(l) !== 'erro') nivel.set(l, a.nivel)

  const rolar = () => {
    const y = `translateY(${-(area.current?.scrollTop ?? 0)}px)`
    if (calha.current) calha.current.style.transform = y
    if (faixa.current) faixa.current.style.transform = y
  }
  useEffect(() => {
    const a = area.current
    if (linha === null || !a) return
    if (document.activeElement !== a) {
      const y = linha * ALT
      if (y < a.scrollTop || y > a.scrollTop + a.clientHeight - ALT * 2) a.scrollTop = Math.max(0, y - a.clientHeight / 2)
    }
    rolar()
  }, [linha])

  return (
    <div className="relative flex h-full overflow-hidden rounded border border-linha bg-campo font-mono text-[14px]" style={{ lineHeight: ALT + 'px' }}>
      <div className="relative z-10 w-11 shrink-0 overflow-hidden border-r border-linha bg-campo text-right text-suave select-none">
        <div ref={calha} className="py-2">
          {Array.from({ length: total }, (_, i) => (
            <div key={i} className={'pr-2 ' + (nivel.has(i) ? (nivel.get(i) === 'erro' ? 'bg-corte text-fundo' : 'font-bold text-corte') : '')}>{i + 1}</div>
          ))}
        </div>
      </div>
      {linha !== null && (
        <div ref={faixa} className="pointer-events-none absolute right-0 left-11" style={{ top: 8 + linha * ALT, height: ALT, background: 'color-mix(in srgb, var(--marca) 22%, transparent)' }} />
      )}
      <textarea
        ref={area} value={texto} spellCheck={false} wrap="off" aria-label="Código da etiqueta"
        onChange={e => aoMudar(e.target.value)} onScroll={rolar}
        onSelect={e => { if (document.activeElement === e.currentTarget) aoClicar(texto.slice(0, e.currentTarget.selectionStart).split('\n').length - 1) }}
        className="relative h-full w-full resize-none bg-transparent px-3 py-2 outline-none"
        style={{ lineHeight: ALT + 'px' }}
      />
    </div>
  )
}
