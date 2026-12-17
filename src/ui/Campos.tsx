import { useState, type ReactNode } from 'react'
import type { Papel } from '../motor'

export const Grupo = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div
    role="group"
    aria-label={rotulo}
    className="flex [&>.botao]:rounded-none [&>.botao:first-child]:rounded-l [&>.botao:last-child]:rounded-r [&>.botao+.botao]:border-l-0"
  >
    {children}
  </div>
)

export function Num({
  r,
  u,
  v,
  m,
  passo = 0.5,
}: {
  r: string
  u?: string
  v: number
  m: (v: number) => void
  passo?: number
}) {
  const [t, setT] = useState<string | null>(null)
  const aplica = (s: string) => {
    const n = parseFloat(s.replace(',', '.'))
    if (!isNaN(n) && n < 500) m(n)
  }
  return (
    <label className="text-[14px] text-suave">
      {r}
      {u && ` (${u})`}
      <input
        inputMode="decimal"
        className="entrada mt-0.5 block w-20!"
        value={t ?? String(+v.toFixed(2)).replace('.', ',')}
        onChange={e => {
          setT(e.target.value)
          aplica(e.target.value)
        }}
        onBlur={() => setT(null)}
        onKeyDown={e => {
          const s = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
          if (s) {
            e.preventDefault()
            setT(null)
            m(+(v + s * passo).toFixed(2))
          }
        }}
      />
    </label>
  )
}

export function Papeis({
  salvos,
  aoUsar,
  aoSalvar,
  aoApagar,
}: {
  salvos: { nome: string; papel: Papel }[]
  aoUsar: (p: Papel) => void
  aoSalvar: (n: string) => void
  aoApagar: (n: string) => void
}) {
  const [nome, setNome] = useState<string | null>(null),
    [usado, setUsado] = useState('')
  if (nome !== null)
    return (
      <form
        className="flex items-end gap-2"
        onSubmit={e => {
          e.preventDefault()
          if (nome.trim()) {
            aoSalvar(nome.trim())
            setUsado(nome.trim())
          }
          setNome(null)
        }}
      >
        <label className="text-[14px] text-suave">
          Nome do papel
          <input
            autoFocus
            className="entrada mt-0.5 block w-40!"
            value={nome}
            placeholder="Roupa 4 colunas"
            onChange={e => setNome(e.target.value)}
          />
        </label>
        <button className="botao forte">Salvar</button>
      </form>
    )
  return (
    <div className="flex items-end gap-2">
      {salvos.length > 0 && (
        <label className="text-[14px] text-suave">
          Papel salvo
          <select
            className="entrada mt-0.5 block w-40!"
            value={usado}
            onChange={e => {
              setUsado(e.target.value)
              const s = salvos.find(x => x.nome === e.target.value)
              if (s) aoUsar({ ...s.papel })
            }}
          >
            <option value="">Escolher</option>
            {salvos.map(s => (
              <option key={s.nome}>{s.nome}</option>
            ))}
          </select>
        </label>
      )}
      <button className="botao" onClick={() => setNome('')}>
        Salvar papel
      </button>
      {usado && salvos.some(s => s.nome === usado) && (
        <button
          className="botao"
          aria-label={`Apagar ${usado}`}
          onClick={() => {
            aoApagar(usado)
            setUsado('')
          }}
        >
          ×
        </button>
      )}
    </div>
  )
}

export function Colunas({ n, aoMudar }: { n: number; aoMudar: (n: number) => void }) {
  const [t, setT] = useState<string | null>(null)
  const por = (v: number) => {
    setT(null)
    if (v >= 1) aoMudar(Math.min(12, v))
  }
  return (
    <div role="group" aria-label="Colunas" className="flex items-center">
      <button
        className="botao rounded-r-none!"
        aria-label="Tirar a última coluna"
        disabled={n <= 1}
        onClick={() => por(n - 1)}
      >
        −
      </button>
      <label className="botao rounded-none! border-x-0! px-2!">
        <input
          id="colunas"
          inputMode="numeric"
          className="h-7 w-9 rounded bg-white text-center text-[#0d3b63]"
          value={t ?? n}
          title="Digite quantas colunas e aperte Enter"
          onFocus={e => e.target.select()}
          onChange={e => setT(e.target.value.replace(/\D/g, ''))}
          onBlur={() => {
            if (t !== null) por(+t)
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') setT(null)
          }}
        />
        {n > 1 ? 'colunas' : 'coluna'}
      </label>
      <button className="botao rounded-l-none!" onClick={() => por(n + 1)}>
        + Adicionar
      </button>
    </div>
  )
}
