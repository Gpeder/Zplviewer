import { corpoDe, rabichoNaEsquerda, temRabicho, type Papel } from '../motor'

/** Desenha só o papel em branco, no formato certo (reto ou com rabicho). */
export function Formas({ papel, pxmm }: { papel: Papel; pxmm: number }) {
  const W = papel.margem * 2 + papel.colunas * papel.larg + (papel.colunas - 1) * papel.vao
  const { larg: L, alt: h } = papel, fino = papel.formato?.startsWith('fino'), r = Math.min(1.2, h / 8), c = corpoDe(papel)
  return (
    <svg className="absolute inset-0 overflow-visible" width={W * pxmm} height={h * pxmm} viewBox={`0 0 ${W} ${h}`} aria-hidden>
      {Array.from({ length: papel.colunas }, (_, i) => {
        const x = papel.margem + i * (L + papel.vao)
        const t = rabichoNaEsquerda(papel) ? `translate(${x + L} 0) scale(-1 1)` : `translate(${x} 0)`
        return (
          <g key={i} transform={t} fill="#fdfdfc" stroke="#0003" strokeWidth={1 / pxmm}>
            {temRabicho(papel) ? <>
              <path d={(fino ? rabichoFino : rabicho)(L, h, c, r)} />
              <g fill="none" stroke="#0004"><path d={`M${c / 2} 0V${h}`} />{!fino && <path strokeDasharray=".8 .8" d={`M${c + 10} ${h * 0.68}H${L}`} />}</g>
            </> : <rect width={L} height={h} rx={r} />}
          </g>
        )
      })}
    </svg>
  )
}

/** Corpo + pescoço fino + rabicho, nas proporções da etiqueta de anel 95 x 11. */
function rabicho(L: number, h: number, c: number, r: number) {
  const cima = h * 0.4, baixo = h * 0.68, fim = Math.min(c + 6, L - 2 * r)
  return `M${r} 0H${c - r}Q${c} 0 ${c} ${r}V${cima - r / 2}Q${c} ${cima} ${c + r / 2} ${cima}H${L - r}Q${L} ${cima} ${L} ${cima + r}V${h - r}Q${L} ${h} ${L - r} ${h}`
    + `H${fim + r}Q${fim} ${h} ${fim} ${h - r}V${baixo + r}Q${fim} ${baixo} ${fim - r} ${baixo}H${c + r}Q${c} ${baixo} ${c} ${baixo + r}V${h - r}Q${c} ${h} ${c - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`
}

/** Corpo + tira fina saindo do meio, nas proporções da etiqueta de joia 95 x 15. */
function rabichoFino(L: number, h: number, c: number, r: number) {
  const m = Math.min(1.2, h / 6), cima = h / 2 - m, baixo = h / 2 + m, k = m * 0.7
  return `M${r} 0H${c - r}Q${c} 0 ${c} ${r}V${cima - k}Q${c} ${cima} ${c + k} ${cima}H${L - k}Q${L} ${cima} ${L} ${cima + k}V${baixo - k}Q${L} ${baixo} ${L - k} ${baixo}`
    + `H${c + k}Q${c} ${baixo} ${c} ${baixo + k}V${h - r}Q${c} ${h} ${c - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`
}
