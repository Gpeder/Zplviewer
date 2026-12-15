import type { Aviso, Etiqueta, Linguagem } from './tipos'
import { lerZPL } from './zpl'
import { lerDPL } from './dpl'
import { lerEPL } from './epl'
import type { Caixa, Impresso } from './render'
export * from './tipos'
export * from './render'
export * from './campos'
export { carregarFontes } from './fontes'
export { mudarColunas } from './colunas'

export function detectar(src: string): Linguagem {
  if (/[\^~](XA|FO|FD|FS|FT|A0|BY|XZ)/i.test(src)) return 'zpl'
  if (/^\s*(N|P\d+(,\d+)?|q\d+|(A|B|LO)-?[\d<][^"\n]*,[^\n]*)\s*$/m.test(src) && !/^(<STX>|\x02)?L\s*$/m.test(src)) return 'epl'
  return 'dpl'
}
export const ler = (src: string, lg: Linguagem, dpi: number) => lg === 'zpl' ? lerZPL(src) : lg === 'epl' ? lerEPL(src, dpi) : lerDPL(src, dpi)

/** Medidas do rolo, em mm. */
export interface Papel {
  larg: number; alt: number; colunas: number; vao: number; margem: number; vaoV: number
  /** rabicho = etiqueta de joia. D/E = lado do rabicho. fino = tira estreita saindo do meio */
  formato?: 'reta' | 'rabichoD' | 'rabichoE' | 'finoD' | 'finoE'
  /** só no rabicho: largura da parte que recebe a impressão */
  corpo?: number
}
export const temRabicho = (p: Papel) => !!p.formato && p.formato !== 'reta'
export const rabichoNaEsquerda = (p: Papel) => p.formato === 'rabichoE' || p.formato === 'finoE'
export const corpoDe = (p: Papel) => temRabicho(p) ? Math.min(p.larg, p.corpo ?? p.larg * 0.62) : p.larg

const meio = (v: number) => Math.round(v * 2) / 2

/** Chuta o papel pelo conteúdo: colunas repetidas, ^PW/^LL ou até onde vai o último item. */
export function adivinharPapel(ets: Etiqueta[], dpi: number): Papel {
  const mm = (p: number) => (p / dpi) * 25.4
  let larg = 0, alt = 0, colunas = 1, vao = 2, margem = 0
  const et = ets[0]
  if (!et) return { larg: 50, alt: 30, colunas: 1, vao: 2, margem: 0, vaoV: 3 }
  let x1 = 0, y1 = 0
  for (const e of ets) for (const i of e.itens) {
    const w = i.rot % 180 ? i.h : i.w, h = i.rot % 180 ? i.w : i.h
    x1 = Math.max(x1, i.x + w)
    y1 = Math.max(y1, e.origem === 'baixo' ? -i.y : i.y + h)
  }
  // mesmo conteúdo, mesma altura e distância constante na horizontal = colunas
  const grupos = new Map<string, number[]>()
  for (const i of et.itens) {
    const k = [i.tipo, i.conteudo, Math.round(i.y), Math.round(i.w), i.rot, i.desenho.t === 'texto' ? i.desenho.linhas[0]?.x.toFixed() : ''].join('|')
    grupos.set(k, [...(grupos.get(k) ?? []), i.x])
  }
  const gs = [...grupos.values()].map(g => g.sort((a, b) => a - b)).filter(g => g.length > 1)
  const n = gs.length ? Math.min(...gs.map(g => g.length)) : 1
  if (n > 1 && gs.length === grupos.size) {
    const g = gs[0], passo = (g[g.length - 1] - g[0]) / (g.length - 1)
    if (g.every((x, i) => Math.abs(x - g[0] - i * passo) <= 16)) {
      colunas = g.length
      const a = Math.min(...et.itens.map(i => i.x))
      const b = Math.max(...et.itens.filter(i => i.x < a + passo * 0.95).map(i => i.x + (i.rot % 180 ? i.h : i.w)))
      larg = Math.max(5, meio(Math.min(mm(passo) - 1, Math.max(mm(passo) - 2, mm(b - a) + 0.5))))
      vao = +(mm(passo) - larg).toFixed(2)
      // centraliza a 1ª etiqueta no conteúdo da 1ª coluna
      margem = Math.max(0, meio(mm((a + b) / 2) - larg / 2))
    }
  }
  if (!larg) larg = et.largura ? +mm(et.largura).toFixed(1) : Math.ceil(mm(x1) + 2)
  alt = et.altura ? +mm(et.altura).toFixed(1) : Math.ceil(mm(y1) + 1.5)
  return { larg: Math.min(larg, 220), alt: Math.min(Math.max(alt, 5), 400), colunas, vao, margem, vaoV: 3 }
}

/** Confere o que ficou fora da etiqueta e o que encostou num código de barras. */
export function conferir(et: Etiqueta, r: Impresso, p: Papel, dpi: number): { avisos: Aviso[]; cortados: Set<number> } {
  const d = (m: number) => (m / 25.4) * dpi
  const cortados = new Set<number>(), avisos: Aviso[] = []
  const areas = Array.from({ length: p.colunas }, (_, i) => ({ x: d(p.margem + i * (p.larg + p.vao) + (rabichoNaEsquerda(p) ? p.larg - corpoDe(p) : 0)), w: d(corpoDe(p)) }))
  et.itens.forEach((it, i) => {
    const t = r.tinta[i] ?? (r.caixas[i].x > r.w || r.caixas[i].y > r.h || r.caixas[i].x + r.caixas[i].w < 0 || r.caixas[i].y + r.caixas[i].h < 0 ? r.caixas[i] : null)
    if (!t) return
    const a = areas.reduce((m, q) => Math.abs(q.x + q.w / 2 - t.x - t.w / 2) < Math.abs(m.x + m.w / 2 - t.x - t.w / 2) ? q : m)
    const dobra = a.x + a.w / 2
    if (temRabicho(p) && it.desenho.t !== 'caixa' && t.x < dobra - 1 && t.x + t.w > dobra + 1) avisos.push({ nivel: 'alerta', linha: it.linha, texto: `"${it.conteudo.slice(0, 28)}" fica em cima da dobra da etiqueta.` })
    const s: [string, number][] = [['esquerda', a.x - t.x], ['direita', t.x + t.w - a.x - a.w], ['em cima', -t.y], ['embaixo', t.y + t.h - r.h]]
    const fora = s.filter(([, v]) => v > 1)
    if (!fora.length) return
    cortados.add(i)
    const nome = it.conteudo ? `"${it.conteudo.slice(0, 28)}"` : it.tipo
    avisos.push({ nivel: 'erro', linha: it.linha, texto: `${nome} ${temRabicho(p) ? 'sai da parte de impressão' : 'sai da etiqueta'}: ${fora.map(([l, v]) => `${((v / dpi) * 25.4).toFixed(1).replace('.', ',')} mm ${l === 'esquerda' || l === 'direita' ? 'na ' + l : l} (${Math.ceil(v)} pontos)`).join(' e ')}.` })
  })
  // cabeça de 4 polegadas, a mais comum: imprime até 104 mm
  const fimX = Math.max(0, ...r.tinta.map(t => t ? (Math.min(t.x + t.w, r.w) / dpi) * 25.4 : 0))
  if (fimX > 104.5) avisos.push({ nivel: 'alerta', texto: `A impressão vai até ${Math.round(fimX)} mm. A maioria das impressoras de etiqueta imprime até 104 mm: o resto não sai.` })
  et.itens.forEach((b, i) => {
    if (b.desenho.t !== 'barras' || !r.tinta[i]) return
    const c = r.tinta[i]!
    et.itens.forEach((o, j) => {
      const t = r.tinta[j]
      if (i === j || !t || o.modo !== 'preto' || o.desenho.t === 'caixa' && !dentro(t, c)) return
      const w = Math.min(c.x + c.w, t.x + t.w) - Math.max(c.x, t.x), h = Math.min(c.y + c.h, t.y + t.h) - Math.max(c.y, t.y)
      if (w > 1 && h > 1 && (o.desenho.t !== 'barras' || j > i)) avisos.push({ nivel: 'alerta', linha: o.linha, texto: `"${o.conteudo.slice(0, 28) || o.tipo}" está por cima do código de barras.` })
    })
  })
  return { avisos, cortados }
}
const dentro = (a: Caixa, b: Caixa) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h
