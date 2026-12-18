import { useEffect, useRef, useState } from 'react'
import { Certo, Seta } from './Icones'

export function Escolha<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
}: {
  rotulo: string
  valor: T
  opcoes: { v: T; nome: string }[]
  aoMudar: (v: T) => void
}) {
  const [aberto, setAberto] = useState(false)
  const [foco, setFoco] = useState(0)
  const caixa = useRef<HTMLDivElement>(null),
    lista = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!aberto) return
    setFoco(
      Math.max(
        0,
        opcoes.findIndex(o => o.v === valor),
      ),
    )
    lista.current?.focus()
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false)
    }
    addEventListener('pointerdown', fora)
    return () => removeEventListener('pointerdown', fora)
  }, [aberto])

  const escolher = (v: T) => {
    aoMudar(v)
    setAberto(false)
    caixa.current?.querySelector('button')?.focus()
  }
  const atual = opcoes.find(o => o.v === valor)

  return (
    <div ref={caixa} className="relative">
      <button
        className="botao w-24 justify-between!"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label={`${rotulo}: ${atual?.nome}`}
        title={rotulo}
        onClick={() => setAberto(!aberto)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setAberto(true)
          }
        }}
      >
        {atual?.nome}
        <span className={'transition-transform ' + (aberto ? 'rotate-180' : '')}>
          <Seta />
        </span>
      </button>
      {aberto && (
        <ul
          ref={lista}
          role="listbox"
          tabIndex={-1}
          aria-label={rotulo}
          aria-activedescendant={`${rotulo}-${foco}`}
          className="absolute top-full left-0 z-30 mt-1 min-w-full rounded-md border border-[#ffffff40] bg-[#0d3b63] p-1 text-white shadow-lg outline-none"
          onKeyDown={e => {
            if (e.key === 'ArrowDown') setFoco(f => Math.min(opcoes.length - 1, f + 1))
            else if (e.key === 'ArrowUp') setFoco(f => Math.max(0, f - 1))
            else if (e.key === 'Enter' || e.key === ' ') escolher(opcoes[foco].v)
            else if (e.key === 'Escape' || e.key === 'Tab') setAberto(false)
            else return
            e.preventDefault()
          }}
        >
          {opcoes.map((o, i) => (
            <li
              key={o.v}
              id={`${rotulo}-${i}`}
              role="option"
              aria-selected={o.v === valor}
              className={
                'flex h-9 cursor-pointer items-center justify-between gap-3 rounded px-3 text-[15px] ' +
                (i === foco ? 'bg-[#ffffff26]' : '')
              }
              onPointerEnter={() => setFoco(i)}
              onClick={() => escolher(o.v)}
            >
              {o.nome}
              {o.v === valor && <Certo />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
