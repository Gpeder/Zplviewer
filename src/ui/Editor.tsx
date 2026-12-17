import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Aviso } from '../motor'

const ALT = 22

// O espelho invisível alinha os números quando a linha quebra.
export function Editor({
  texto,
  aoMudar,
  linha,
  avisos,
  aoClicar,
}: {
  texto: string
  aoMudar: (t: string) => void
  linha: number | null
  avisos: Aviso[]
  aoClicar: (l: number) => void
}) {
  const area = useRef<HTMLTextAreaElement>(null),
    espelho = useRef<HTMLDivElement>(null)
  const [larg, setLarg] = useState(0)
  const nivel = new Map<number, string>()
  for (const a of avisos)
    if (a.nivel !== 'info') for (const l of a.linhas ?? []) if (nivel.get(l) !== 'erro') nivel.set(l, a.nivel)

  const rolar = () => {
    if (espelho.current) espelho.current.style.transform = `translateY(${-(area.current?.scrollTop ?? 0)}px)`
  }
  const medir = () => {
    if (area.current) setLarg(area.current.clientWidth)
  }
  useLayoutEffect(() => {
    medir()
    rolar()
  }, [texto])
  useEffect(() => {
    const ro = new ResizeObserver(medir)
    if (area.current) ro.observe(area.current)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const a = area.current,
      l = linha === null ? null : (espelho.current?.children[linha] as HTMLElement | undefined)
    if (!a || !l) return
    if (document.activeElement !== a) {
      const y = l.offsetTop
      if (y < a.scrollTop || y + l.offsetHeight > a.scrollTop + a.clientHeight)
        a.scrollTop = Math.max(0, y - a.clientHeight / 2)
    }
    rolar()
  }, [linha])

  const jeito = 'whitespace-pre-wrap [overflow-wrap:anywhere]'
  return (
    <div
      className="relative h-full overflow-hidden rounded border border-linha bg-campo font-mono text-[14px]"
      style={{ lineHeight: ALT + 'px' }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-11 border-r border-linha" />
      <div
        ref={espelho}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 py-2 select-none"
      >
        {texto.split('\n').map((t, i) => (
          <div
            key={i}
            className="flex"
            style={{
              minHeight: ALT,
              background: i === linha ? 'color-mix(in srgb, var(--marca) 22%, transparent)' : undefined,
            }}
          >
            <div
              className={
                'w-11 shrink-0 pr-2 text-right ' +
                (nivel.has(i)
                  ? nivel.get(i) === 'erro'
                    ? 'bg-corte text-fundo'
                    : 'font-bold text-corte'
                  : 'text-suave')
              }
            >
              {i + 1}
            </div>
            <div className={`invisible shrink-0 px-3 ${jeito}`} style={{ width: larg }}>
              {t}
            </div>
          </div>
        ))}
      </div>
      <textarea
        ref={area}
        value={texto}
        spellCheck={false}
        wrap="soft"
        aria-label="Código da etiqueta"
        onChange={e => aoMudar(e.target.value)}
        onScroll={rolar}
        onSelect={e => {
          if (document.activeElement === e.currentTarget)
            aoClicar(texto.slice(0, e.currentTarget.selectionStart).split('\n').length - 1)
        }}
        className={`absolute inset-y-0 right-0 left-11 resize-none bg-transparent px-3 py-2 outline-none ${jeito}`}
        style={{ lineHeight: ALT + 'px', width: 'calc(100% - 2.75rem)' }}
      />
    </div>
  )
}
