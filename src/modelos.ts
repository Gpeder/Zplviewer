import type { Linguagem, Papel } from './motor'
import { fontesEPL } from './motor/epl'

/**
 * Modelos prontos. Tudo em mm, contando do canto de cima da etiqueta.
 * Você só diz o espaço de cada coisa: a letra e as barras usam o maior tamanho que cabe ali.
 * O mesmo desenho vira ZPL, DPL ou EPL. Pra criar um novo, copie um da lista e mude os números.
 */
type Item = { x: number; y: number; larg: number; alt: number } & (
  /** max = quantas letras precisam caber */
  | { t: 'texto'; v: string; max: number; lado?: 'L' | 'C' | 'R' }
  | { t: 'ean13' | 'code128'; semNumero?: boolean }
  | { t: 'linha' }
)
export interface Modelo { id: string; grupo: string; nome: string; papel: Papel; itens: Item[]; valores: Record<string, string> }

const PRODUTO = { descricao: 'NOME PRODUTO', referencia: '0000', tamanho: 'U', cor: 'UNICA', preco: '0,00', codbarras: '1234567890128' }
const ENVIO = { destinatario: 'NOME CLIENTE', endereco: 'ENDERECO, 000 - BAIRRO', cidade: 'CIDADE - UF', cep: '00000-000', pedido: '0000', volume: '1/1', codbarras: 'PEDIDO0000' }

type Lado = 'rabichoD' | 'rabichoE' | 'finoD' | 'finoE'
const papelRabicho = (larg: number, alt: number, corpo: number, formato: Lado, margem: number): Papel => ({ larg, alt, colunas: 1, vao: 0, margem, vaoV: 3, formato, corpo })

/** Barras na 1ª metade, textos na 2ª. No meio fica a dobra. */
function rabicho(larg: number, alt: number, corpo: number, lado: Lado = 'rabichoD'): Pick<Modelo, 'papel' | 'itens' | 'valores'> {
  const k = alt / 11, x0 = lado.endsWith('E') ? larg - corpo : 0, meio = x0 + corpo / 2, util = corpo / 2 - 4
  return {
    papel: papelRabicho(larg, alt, corpo, lado, 5), valores: PRODUTO,
    itens: [
      { t: 'ean13', x: x0 + 1.5, y: 0.9 * k, larg: corpo / 2 - 2.5, alt: 9.2 * k },
      { t: 'texto', v: '<referencia>', x: meio + 2, y: 0.9 * k, larg: util - 10, alt: 2.5 * k, max: 8 },
      { t: 'texto', v: 'TAM <tamanho>', x: meio + 2 + util - 9.5, y: 0.9 * k, larg: 9.5, alt: 2.5 * k, max: 6, lado: 'R' },
      { t: 'texto', v: '<descricao>', x: meio + 2, y: 4.1 * k, larg: util, alt: 2 * k, max: 20 },
      { t: 'texto', v: 'R$ <preco>', x: meio + 2, y: 6.9 * k, larg: util, alt: 3.3 * k, max: 11 },
    ],
  }
}

/** Nome em cima, barras no meio, referência e tamanho embaixo à esquerda e preço à direita. */
function produto(larg: number, alt: number, colunas: number, vao: number, margem = 1): Pick<Modelo, 'papel' | 'itens' | 'valores'> {
  const m = larg * 0.04, util = larg - 2 * m
  return {
    papel: { larg, alt, colunas, vao, margem, vaoV: 3 }, valores: PRODUTO,
    itens: [
      { t: 'texto', v: '<descricao>', x: m, y: alt * 0.06, larg: util, alt: alt * 0.11, max: 20, lado: 'C' },
      { t: 'ean13', x: m, y: alt * 0.21, larg: util, alt: alt * 0.48 },
      { t: 'texto', v: 'REF <referencia>', x: m, y: alt * 0.74, larg: util * 0.4, alt: alt * 0.085, max: 12 },
      { t: 'texto', v: 'TAM <tamanho>', x: m, y: alt * 0.86, larg: util * 0.4, alt: alt * 0.085, max: 8 },
      { t: 'texto', v: 'R$ <preco>', x: m + util * 0.42, y: alt * 0.74, larg: util * 0.58, alt: alt * 0.205, max: 11, lado: 'R' },
    ],
  }
}

export const MODELOS: Modelo[] = [
  { id: 'anel-95x11', grupo: 'Joia e ótica (rabicho)', nome: 'Anel 95 × 11', ...rabicho(95, 11, 59) },
  {
    // os dois lados saem iguais: dobra no meio e lê dos dois lados
    id: 'joia-95x15', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 95 × 15, rabicho fino', valores: PRODUTO,
    papel: papelRabicho(95, 15, 61, 'finoD', 2),
    itens: [0, 30.5].flatMap((x): Item[] => [
      { t: 'texto', v: '<referencia>', x: x + 2, y: 1.2, larg: 16, alt: 2.5, max: 10 },
      { t: 'texto', v: 'TAM <tamanho>', x: x + 18.5, y: 1.2, larg: 10, alt: 2.5, max: 6, lado: 'R' },
      { t: 'ean13', x: x + 1.5, y: 4.6, larg: 27.5, alt: 5.6, semNumero: true },
      { t: 'texto', v: 'R$ <preco>', x: x + 2, y: 11, larg: 26.5, alt: 3, max: 11, lado: 'C' },
    ]),
  },
  { id: 'joia-95x12', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 95 × 12', ...rabicho(95, 12, 60) },
  { id: 'joia-95x12-esq', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 95 × 12, rabicho à esquerda', ...rabicho(95, 12, 60, 'rabichoE') },
  { id: 'joia-92x10', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 92 × 10', ...rabicho(92, 10, 58) },
  {
    id: 'roupa-4-colunas', grupo: 'Roupa', nome: 'Roupa 23,5 × 17, 4 colunas', valores: PRODUTO,
    papel: { larg: 23.5, alt: 17, colunas: 4, vao: 1.5, margem: 1.5, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 1, y: 1, larg: 21.5, alt: 2, max: 17, lado: 'C' },
      { t: 'ean13', x: 1, y: 3.8, larg: 21.5, alt: 6 },
      { t: 'texto', v: '<cor>', x: 1, y: 10.7, larg: 12, alt: 1.8, max: 10 },
      { t: 'texto', v: 'TAM <tamanho>', x: 13.5, y: 10.7, larg: 9, alt: 1.8, max: 7, lado: 'R' },
      { t: 'texto', v: '<referencia>', x: 1, y: 13.6, larg: 8.5, alt: 2, max: 7 },
      { t: 'texto', v: 'R$ <preco>', x: 9.7, y: 13.2, larg: 12.8, alt: 2.6, max: 11, lado: 'R' },
    ],
  },
  {
    id: 'tag-40x60', grupo: 'Roupa', nome: 'Tag de roupa 40 × 60, 2 colunas', valores: PRODUTO,
    papel: { larg: 40, alt: 60, colunas: 2, vao: 3, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 2, y: 9, larg: 36, alt: 3.2, max: 20, lado: 'C' },
      { t: 'texto', v: 'REF <referencia>', x: 2, y: 14.2, larg: 36, alt: 2.5, max: 18, lado: 'C' },
      { t: 'texto', v: 'COR <cor>', x: 2, y: 18.2, larg: 36, alt: 2.5, max: 18, lado: 'C' },
      { t: 'texto', v: 'TAM <tamanho>', x: 2, y: 22.8, larg: 36, alt: 5.5, max: 7, lado: 'C' },
      { t: 'ean13', x: 2, y: 31, larg: 36, alt: 15 },
      { t: 'texto', v: 'R$ <preco>', x: 2, y: 49, larg: 36, alt: 7, max: 11, lado: 'C' },
    ],
  },
  { id: 'produto-33x22', grupo: 'Produto', nome: 'Produto 33 × 22, 3 colunas', ...produto(33, 22, 3, 2) },
  { id: 'produto-40x25', grupo: 'Produto', nome: 'Produto 40 × 25, 2 colunas', ...produto(40, 25, 2, 3) },
  { id: 'produto-50x30', grupo: 'Produto', nome: 'Produto 50 × 30, 2 colunas', ...produto(50, 30, 2, 2) },
  {
    id: 'caixa-100x50', grupo: 'Caixa e envio', nome: 'Caixa 100 × 50', valores: PRODUTO,
    papel: { larg: 100, alt: 50, colunas: 1, vao: 0, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 4, y: 4, larg: 92, alt: 6.5, max: 24 },
      { t: 'texto', v: 'REF <referencia>', x: 4, y: 13.5, larg: 46, alt: 4, max: 16 },
      { t: 'texto', v: 'COR <cor>', x: 52, y: 13.5, larg: 44, alt: 4, max: 16 },
      { t: 'linha', x: 4, y: 20, larg: 92, alt: 0.4 },
      { t: 'ean13', x: 3, y: 23.5, larg: 48, alt: 23 },
      { t: 'texto', v: 'TAM <tamanho>', x: 54, y: 23.5, larg: 42, alt: 8, max: 7, lado: 'R' },
      { t: 'texto', v: 'R$ <preco>', x: 54, y: 35.5, larg: 42, alt: 10, max: 11, lado: 'R' },
    ],
  },
  {
    id: 'envio-100x150', grupo: 'Caixa e envio', nome: 'Envio 100 × 150', valores: ENVIO,
    papel: { larg: 100, alt: 150, colunas: 1, vao: 0, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: 'DESTINATARIO', x: 5, y: 7, larg: 90, alt: 3, max: 30 },
      { t: 'texto', v: '<destinatario>', x: 5, y: 13, larg: 90, alt: 7, max: 24 },
      { t: 'texto', v: '<endereco>', x: 5, y: 24, larg: 90, alt: 5, max: 38 },
      { t: 'texto', v: '<cidade>', x: 5, y: 32, larg: 90, alt: 5, max: 30 },
      { t: 'texto', v: 'CEP <cep>', x: 5, y: 41, larg: 90, alt: 9, max: 13 },
      { t: 'linha', x: 5, y: 56, larg: 90, alt: 0.5 },
      { t: 'texto', v: 'PEDIDO <pedido>', x: 5, y: 62, larg: 90, alt: 8, max: 17 },
      { t: 'texto', v: 'VOLUME <volume>', x: 5, y: 74, larg: 90, alt: 6, max: 17 },
      { t: 'linha', x: 5, y: 86, larg: 90, alt: 0.5 },
      { t: 'code128', x: 5, y: 94, larg: 90, alt: 46 },
    ],
  },
]

interface Letra { cod: string; alt: number; passo: number }

/** A maior letra que cabe na altura e na largura, sem ficar esticada demais. */
function maiorLetra(lista: Letra[], alt: number, larg: number, max: number) {
  const cabe = lista.filter(l => l.alt <= alt * 1.04 && l.passo * max <= larg * 1.01)
  const menor = lista.reduce((a, b) => b.passo < a.passo || (b.passo === a.passo && b.alt < a.alt) ? b : a)
  return cabe.sort((a, b) => b.alt * Math.sqrt(b.passo) - a.alt * Math.sqrt(a.passo))[0] ?? menor
}
/** fontes fixas com os multiplicadores que ainda ficam bonitos */
function combinar(f: { cod: string; w: number; h: number; gap: number }[], junta: (cod: string, mx: number, my: number) => string, ponto: number) {
  const out: Letra[] = []
  for (const q of f) for (const mx of [1, 2, 3]) for (const my of [1, 2, 3]) {
    const r = (q.w * mx) / (q.h * my)
    if (r >= 0.36 && r <= 0.75) out.push({ cod: junta(q.cod, mx, my), alt: q.h * my * ponto, passo: (q.w + q.gap) * mx * ponto })
  }
  return out
}

export function gerar(m: Modelo, lg: Linguagem, dpi: number) {
  const ponto = 25.4 / dpi, pt = (mm: number) => Math.round(mm / ponto)
  const { margem, larg, vao, colunas: n, alt } = m.papel
  const total = Math.min(pt(104), pt(margem * 2 + n * larg + (n - 1) * vao))
  /** barras: a mais grossa que cabe, já contando a folga dos lados, e centralizada */
  const barras = (i: Item) => {
    const mods = i.t === 'ean13' ? 95 : 11 * m.valores.codbarras.length + 35
    const mod = Math.max(1, Math.min(6, Math.floor(pt(i.larg) / (mods + (i.t === 'ean13' ? 8 : 10)))))
    return { mod, x: i.x + (i.larg - mods * mod * ponto) / 2, largura: mods * mod * ponto }
  }
  const porColuna = (f: (i: Item, x0: number) => string[]) => Array.from({ length: n }, (_, c) => m.itens.flatMap(i => f(i, margem + c * (larg + vao))).join('\n'))

  if (lg === 'zpl') {
    const cols = porColuna((i, x0) => {
      if (i.t === 'linha') return [`^FO${pt(x0 + i.x)},${pt(i.y)}^GB${pt(i.larg)},${Math.max(2, pt(i.alt))},${Math.max(2, pt(i.alt))}^FS`]
      if (i.t === 'texto') {
        // a maiúscula ocupa uns 72% da altura da fonte 0 e a letra larga chega a 60% da altura
        const h = Math.max(13, Math.round(Math.min(pt(i.alt) / 0.72, pt(i.larg) / i.max / 0.6)))
        return [`^FO${pt(x0 + i.x)},${Math.max(0, Math.round(pt(i.y) + (pt(i.alt) - 0.76 * h) / 2))}^A0N,${h},${h}^FB${pt(i.larg)},1,0,${i.lado ?? 'L'},0^FD${i.v}^FS`]
      }
      const b = barras(i), num = i.semNumero ? 0 : i.t === 'ean13' ? 9 * b.mod : 6 + 9 * Math.min(4, b.mod)
      return [`^FO${pt(x0 + b.x)},${pt(i.y)}^BY${b.mod}^${i.t === 'ean13' ? 'BE' : 'BC'}N,${pt(i.alt) - num},${i.semNumero ? 'N' : 'Y'},N^FD<codbarras>^FS`]
    })
    return `^XA\n^CI28\n^PW${total}\n^LL${pt(alt)}\n\n${cols.join('\n\n')}\n\n^XZ\n`
  }

  // DPL e EPL não centralizam letra fixa. O que seria centralizado começa junto com as barras,
  // e o que fica na direita guarda espaço pro texto mais comprido. Assim nunca corta.
  const bc = m.itens.find(i => i.t === 'ean13')
  const encaixar = (i: Item & { t: 'texto' }, lista: Letra[], altMax: number) => {
    const l = maiorLetra(lista, altMax, i.larg, i.max)
    if (i.lado === 'R') return { l, x: i.x + Math.max(0, i.larg - l.passo * i.max) }
    if (i.lado === 'C' && bc) {
      const dono = m.itens.filter(b => b.t === 'ean13' && b.x <= i.x + i.larg && b.x + b.larg >= i.x)[0] ?? bc
      const x = Math.max(i.x, barras(dono).x), l2 = maiorLetra(lista, altMax, i.x + i.larg - x, i.max)
      if (l2.alt >= l.alt * 0.8 && x + l2.passo * i.max <= i.x + i.larg + 0.3) return { l: l2, x }
    }
    return { l, x: i.x }
  }

  if (lg === 'epl') {
    const letras = combinar(fontesEPL(dpi).slice(0, 4).map(([w, h, gap], k) => ({ cod: String(k + 1), w, h, gap })), (c, x, y) => `${c},${x},${y}`, ponto * (dpi >= 600 ? 2 : 1))
    const cols = porColuna((i, x0) => {
      if (i.t === 'linha') return [`LO${pt(x0 + i.x)},${pt(i.y)},${pt(i.larg)},${Math.max(2, pt(i.alt))}`]
      if (i.t === 'texto') { const { l, x } = encaixar(i, letras, i.alt * 1.12); return [`A${pt(x0 + x)},${pt(i.y + (i.alt - l.alt) / 2)},0,${l.cod},N,"${i.v}"`] }
      const b = barras(i), num = i.semNumero ? 0 : i.t === 'ean13' ? 9 * b.mod : 6 + 9 * Math.min(4, b.mod)
      return [`B${pt(x0 + b.x)},${pt(i.y)},0,${i.t === 'ean13' ? 'E30' : '1'},${b.mod},${b.mod * 2},${pt(i.alt) - num},${i.semNumero ? 'N' : 'B'},"<codbarras>"`]
    })
    return `N\nq${total}\nQ${pt(alt)},${pt(m.papel.vaoV)}\nS2\nD9\n\n${cols.join('\n\n')}\n\nP1\n`
  }

  const pol = (mm: number, t = 4) => String(Math.max(0, Math.round((mm / 25.4) * 100))).padStart(t, '0'), esc = 25.4 / 203
  const letras = combinar([['1', 7, 13, 2], ['2', 10, 18, 2], ['3', 14, 27, 2], ['4', 18, 36, 3], ['5', 18, 52, 3]].map(([cod, w, h, gap]) => ({ cod, w, h, gap }) as { cod: string; w: number; h: number; gap: number }), (c, x, y) => `${c}${x}${y}`, esc)
  const cols = porColuna((i, x0) => {
    const base = (y: number) => pol(alt - y)
    if (i.t === 'linha') return [`1X11000${base(i.y + i.alt)}${pol(x0 + i.x)}L${pol(i.larg, 3)}${pol(i.alt, 3)}`]
    if (i.t === 'texto') { const { l, x } = encaixar(i, letras, i.alt); return [`1${l.cod}000${base(i.y + (i.alt + l.alt) / 2)}${pol(x0 + x)}${i.v}`] }
    const b = barras(i), q = m.valores.codbarras.length
    const num = maiorLetra(letras, i.t === 'ean13' ? 1.9 * Math.min(2, b.mod) * 0.75 : 5, b.largura, q), altNum = i.semNumero ? 0 : num.alt + 0.5
    const M = b.mod < 10 ? b.mod : 9
    return [
      `1${i.t === 'ean13' ? 'f' : 'e'}${M}${M}${pol(i.alt - altNum, 3)}${base(i.y + i.alt - altNum)}${pol(x0 + b.x)}<codbarras>`,
      ...i.semNumero ? [] : [`1${num.cod}000${base(i.y + i.alt)}${pol(x0 + b.x + (b.largura - num.passo * q) / 2)}<codbarras>`],
    ]
  })
  return `<STX>L\nD11\nH12\nPC\n${cols.join('\n')}\nE\n`
}
