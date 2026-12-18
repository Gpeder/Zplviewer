import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Formas } from './Formas'
import { revelar, type Caixa, type Etiqueta, type Impresso, type Papel } from '../motor'

export interface Folha {
  et: Etiqueta
  imp: Impresso
  cortados: Set<number>
}

export type Arrastar = (e: number, i: number, dx: number, dy: number, fim: boolean) => void

const REGUA = 26,
  BORDA = 2

export function Rolo({
  folhas,
  papel,
  dpi,
  pxmm,
  calor,
  linha,
  aoEscolher,
  arrastar,
}: {
  folhas: Folha[]
  papel: Papel
  dpi: number
  pxmm: number
  calor: number
  linha: number | null
  aoEscolher: (linha: number | null) => void
  arrastar?: Arrastar
}) {
  const largTotal = papel.margem * 2 + papel.colunas * papel.larg + (papel.colunas - 1) * papel.vao
  const passo = papel.alt + papel.vaoV
  const W = (largTotal + BORDA * 2) * pxmm,
    H = (folhas.length * passo + papel.vaoV) * pxmm
  return (
    <div className="relative mx-auto" style={{ width: W + REGUA + 12, height: H + REGUA + 12 }}>
      <Regua mm={largTotal} pxmm={pxmm} x={REGUA + BORDA * pxmm} y={0} />
      <Regua mm={papel.alt} pxmm={pxmm} x={0} y={REGUA + papel.vaoV * pxmm} vertical />
      <div className="forro absolute" style={{ left: REGUA, top: REGUA, width: W, height: H }}>
        {folhas.map((f, i) => (
          <div
            key={i}
            className="absolute"
            style={{
              left: BORDA * pxmm,
              top: (papel.vaoV + i * passo) * pxmm,
              width: largTotal * pxmm,
              height: papel.alt * pxmm,
            }}
          >
            <Formas papel={papel} pxmm={pxmm} />
            <Tinta folha={f} escala={(pxmm * 25.4) / dpi} calor={calor} />
            <Marcas
              folha={f}
              linha={linha}
              aoEscolher={aoEscolher}
              arrastar={arrastar && ((...a) => arrastar(i, ...a))}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

export function Tinta({ folha, escala, calor }: { folha: Folha; escala: number; calor: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const nitidez = Math.ceil(escala * Math.min(2, window.devicePixelRatio || 1))
  useEffect(() => {
    if (ref.current) revelar(ref.current, folha.imp, nitidez, calor)
  }, [folha, nitidez, calor])
  return (
    <canvas ref={ref} role="img" aria-label="Etiqueta simulada" className="absolute inset-0 h-full w-full" />
  )
}

const area = (c: Caixa) => c.w * c.h
// Distância, em pixels da tela, em que o item gruda no alinhamento.
const IMA = 6
interface Guia {
  x1: number
  x2: number
  y1: number
  y2: number
}
interface Pega {
  i: number
  x: number
  y: number
  dx: number
  dy: number
  quadro: number
  c: Caixa
}
// Início, meio e fim da caixa num eixo.
const pontos = (b: Caixa, eixo: 'x' | 'y') => {
  const a = eixo === 'x' ? b.x : b.y,
    t = eixo === 'x' ? b.w : b.h
  return [a, a + t / 2, a + t]
}

function Marcas({
  folha,
  linha,
  aoEscolher,
  arrastar,
}: {
  folha: Folha
  linha: number | null
  aoEscolher: (l: number | null) => void
  arrastar?: (i: number, dx: number, dy: number, fim: boolean) => void
}) {
  const { et, imp, cortados } = folha
  const svg = useRef<SVGSVGElement>(null)
  const pega = useRef<Pega | null>(null)
  const [guias, setGuias] = useState<Guia[]>([])
  const delta = (ev: PointerEvent) => {
    const p = pega.current!,
      k = imp.w / svg.current!.getBoundingClientRect().width
    p.dx = (ev.clientX - p.x) * k
    p.dy = (ev.clientY - p.y) * k
    // Alt solta o ímã.
    setGuias(ev.altKey ? [] : alinhar(p, k * IMA))
  }
  // Procura outro item com a borda ou o meio na mesma reta e gruda nele.
  const alinhar = (p: Pega, lim: number) => {
    const c = { x: p.c.x + p.dx, y: p.c.y + p.dy, w: p.c.w, h: p.c.h }
    const melhor = {
      x: { d: lim, v: 0, alvo: 0, outro: null as Caixa | null },
      y: { d: lim, v: 0, alvo: 0, outro: null as Caixa | null },
    }
    et.itens.forEach((_, j) => {
      if (j === p.i) return
      const o = imp.tinta[j] ?? imp.caixas[j]
      if (o.w > imp.w * 0.9 && o.h > imp.h * 0.6) return
      for (const eixo of ['x', 'y'] as const) {
        const meus = pontos(c, eixo),
          deles = pontos(o, eixo)
        meus.forEach((m, n) => {
          const d = Math.abs(deles[n] - m)
          if (d < melhor[eixo].d) melhor[eixo] = { d, v: deles[n] - m, alvo: deles[n], outro: o }
        })
      }
    })
    const out: Guia[] = []
    const { x: mx, y: my } = melhor
    if (my.outro) {
      p.dy += my.v
      c.y += my.v
      out.push({
        x1: Math.min(c.x, my.outro.x) - 8,
        x2: Math.max(c.x + c.w, my.outro.x + my.outro.w) + 8,
        y1: my.alvo,
        y2: my.alvo,
      })
    }
    if (mx.outro) {
      p.dx += mx.v
      c.x += mx.v
      out.push({
        x1: mx.alvo,
        x2: mx.alvo,
        y1: Math.min(c.y, mx.outro.y) - 8,
        y2: Math.max(c.y + c.h, mx.outro.y + mx.outro.h) + 8,
      })
    }
    return out
  }
  const ordem = useMemo(
    () => et.itens.map((_, i) => i).sort((a, b) => area(imp.caixas[b]) - area(imp.caixas[a])),
    [et, imp],
  )
  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${imp.w} ${imp.h}`}
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full overflow-visible"
      onClick={() => aoEscolher(null)}
    >
      {ordem.map(i => {
        const c = imp.tinta[i] ?? imp.caixas[i],
          it = et.itens[i],
          sel = linha === it.linha,
          corta = cortados.has(i)
        return (
          <rect
            key={i}
            x={c.x - 2}
            y={c.y - 2}
            width={c.w + 4}
            height={c.h + 4}
            vectorEffect="non-scaling-stroke"
            className={(arrastar ? 'cursor-move touch-none' : 'cursor-pointer') + ' hover:fill-[#17568c33]'}
            fill={sel ? '#17568c2e' : 'transparent'}
            stroke={corta ? '#e0301e' : sel ? '#17568c' : 'none'}
            strokeWidth={2}
            strokeDasharray={corta && !sel ? '5 3' : undefined}
            onClick={e => {
              e.stopPropagation()
              aoEscolher(it.linha)
            }}
            onPointerDown={ev => {
              if (!arrastar || ev.button !== 0) return
              ev.currentTarget.setPointerCapture(ev.pointerId)
              pega.current = { i, x: ev.clientX, y: ev.clientY, dx: 0, dy: 0, quadro: 0, c: { ...c } }
              aoEscolher(it.linha)
            }}
            onPointerMove={ev => {
              const p = pega.current
              if (!p || p.i !== i) return
              delta(ev)
              cancelAnimationFrame(p.quadro)
              p.quadro = requestAnimationFrame(() => arrastar!(i, p.dx, p.dy, false))
            }}
            onPointerUp={ev => {
              const p = pega.current
              if (!p || p.i !== i) return
              delta(ev)
              cancelAnimationFrame(p.quadro)
              pega.current = null
              setGuias([])
              arrastar!(i, p.dx, p.dy, true)
            }}
          >
            <title>{`${it.tipo}${it.conteudo ? ': ' + it.conteudo : ''} (linha ${it.linha + 1})`}</title>
          </rect>
        )
      })}
      {guias.map((g, n) => (
        <line
          key={n}
          {...g}
          stroke="#e0218a"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      ))}
    </svg>
  )
}

function Regua({
  mm,
  pxmm,
  x,
  y,
  vertical,
}: {
  mm: number
  pxmm: number
  x: number
  y: number
  vertical?: boolean
}) {
  const n = Math.floor(mm),
    rot = pxmm > 5 ? 5 : pxmm > 2.4 ? 10 : 20,
    t = mm * pxmm
  return (
    <svg
      className="absolute"
      style={{ left: x, top: y, overflow: 'visible' }}
      width={vertical ? REGUA : t}
      height={vertical ? t : REGUA}
      aria-hidden
    >
      {Array.from({ length: n + 1 }, (_, i) => {
        if (pxmm < 4 && i % 5) return null
        const p = i * pxmm,
          g = i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3
        return (
          <g key={i} stroke="#fff" strokeOpacity={0.85}>
            {vertical ? (
              <line x1={REGUA - g - 2} x2={REGUA - 2} y1={p} y2={p} />
            ) : (
              <line y1={REGUA - g - 2} y2={REGUA - 2} x1={p} x2={p} />
            )}
            {i % rot === 0 && (
              <text
                stroke="none"
                fill="#fff"
                fontSize={13}
                textAnchor={vertical ? 'end' : 'middle'}
                x={vertical ? REGUA - 13 : p}
                y={vertical ? p + 4 : 13}
              >
                {i}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
