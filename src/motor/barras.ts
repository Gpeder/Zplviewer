// @ts-ignore
import bwip from 'bwip-js/browser'
import type { Codigo, Desenho, LinhaTexto } from './tipos'
import { medir } from './fontes'

const raw = (o: object): any => (bwip as any).raw(o)[0]

export function digitoEAN(d: string) {
  let s = 0
  for (let i = d.length - 1, p = 3; i >= 0; i--, p = 4 - p) s += +d[i] * p
  return String((10 - (s % 10)) % 10)
}

const DUAS_LARGURAS = new Set([
  'code39',
  'interleaved2of5',
  'industrial2of5',
  'code2of5',
  'iata2of5',
  'rationalizedCodabar',
  'code11',
  'msi',
])

export interface OpcoesBarra {
  tipo: string
  texto: string
  fina: number
  larga: number
  altura: number
  legenda: boolean
  legendaAcima?: boolean
  mostrar?: string
  extra?: object
  dv?: boolean
}
export interface Simbolo {
  w: number
  h: number
  desenho: Desenho
  topoBarras: number
}

export function linear(o: OpcoesBarra): Simbolo {
  const r = raw({ bcid: o.tipo, text: o.texto, ...o.extra })
  const duas = DUAS_LARGURAS.has(o.tipo)
  const barras: [number, number][] = []
  const guardas: number[] = []
  let x = 0,
    mod = 0
  r.sbs.forEach((n: number, i: number) => {
    const larg = duas ? (n > 1 ? o.larga : o.fina) : n * o.fina
    if (i % 2 === 0 && larg) {
      if (ehGuarda(o.tipo, mod)) guardas.push(barras.length)
      barras.push([x, larg])
    }
    x += larg
    mod += n
  })
  const codigo: Codigo = {
    tipo: o.tipo,
    texto: o.texto,
    fina: o.fina,
    larga: o.larga,
    legenda: o.legenda,
    acima: !!o.legendaAcima,
    dv: !!o.dv,
  }
  const d: Desenho = { t: 'barras', codigo, barras, altura: o.altura }
  let h = o.altura
  if (o.legenda) {
    const varejo = ['ean13', 'ean8', 'upca', 'upce'].includes(o.tipo)
    const m = o.fina
    if (varejo) {
      const tam = 10 * m
      d.fonte = { familia: 'mono', tam, peso: 500, escalaX: 1, passo: 7 * m }
      d.guarda = 5 * m
      d.guardas = guardas
      d.legenda = digitosVarejo(o.tipo, o.mostrar ?? o.texto, m, o.altura + 8.5 * m)
      h += 9 * m
    } else {
      const mag = Math.max(1, Math.min(m, 4))
      d.fonte = { familia: 'mono', tam: 9.6 * mag, peso: 500, escalaX: 1, passo: 6 * mag }
      const t = o.mostrar ?? o.texto
      const w = medir(t, d.fonte)
      const alto = 9 * mag
      if (o.legendaAcima) {
        d.legenda = [{ texto: t, x: (x - w) / 2, base: -3 - mag }]
      } else {
        d.legenda = [{ texto: t, x: (x - w) / 2, base: o.altura + 6 + 7 * mag }]
        h += 6 + alto
      }
    }
  }
  return { w: x, h, desenho: d, topoBarras: 0 }
}

function ehGuarda(tipo: string, mod: number) {
  if (tipo === 'ean13') return mod < 3 || (mod >= 45 && mod < 50) || mod >= 92
  if (tipo === 'ean8') return mod < 3 || (mod >= 31 && mod < 36) || mod >= 64
  if (tipo === 'upca') return mod < 10 || (mod >= 45 && mod < 50) || mod >= 85
  if (tipo === 'upce') return mod < 3 || mod >= 45
  return false
}

function digitosVarejo(tipo: string, t: string, m: number, base: number): LinhaTexto[] {
  const g = (s: string, mod: number) => ({ texto: s, x: mod * m, base })
  if (tipo === 'ean13') return [g(t[0], -9), g(t.slice(1, 7), 3), g(t.slice(7, 13), 50)]
  if (tipo === 'ean8') return [g(t.slice(0, 4), 3), g(t.slice(4, 8), 36)]
  if (tipo === 'upca') return [g(t[0], -9), g(t.slice(1, 6), 10), g(t.slice(6, 11), 50), g(t[11] ?? '', 97)]
  return [g(t[0], -9), g(t.slice(1, 7), 3), g(t[7] ?? '', 53)]
}

export function matriz(tipo: string, texto: string, mx: number, my: number, extra: object = {}): Simbolo {
  const r = raw({ bcid: tipo, text: texto, ...extra })
  return {
    w: r.pixx * mx,
    h: r.pixy * my,
    topoBarras: 0,
    desenho: {
      t: 'matriz',
      codigo: {
        tipo,
        texto,
        fina: mx,
        larga: my,
        legenda: false,
        acima: false,
        dv: false,
        ecc: (extra as any).eclevel,
      },
      px: r.pixs,
      cols: r.pixx,
      rows: r.pixy,
      mx,
      my,
    },
  }
}

export function code128Manual(texto: string, lerCodigo: (s: string, i: number) => [number, number] | null) {
  const cods: number[] = []
  let sub: 'A' | 'B' | 'C' = 'B',
    visivel = ''
  for (let i = 0; i < texto.length;) {
    const esp = lerCodigo(texto, i)
    if (esp) {
      const [v, n] = esp
      i += n
      if (v >= 103) {
        if (!cods.length) {
          cods.push(v)
          sub = v === 103 ? 'A' : v === 104 ? 'B' : 'C'
        }
        continue
      }
      if (!cods.length) cods.push(104)
      if (v === 99 && sub !== 'C') sub = 'C'
      else if (v === 100 && sub !== 'B') sub = 'B'
      else if (v === 101 && sub !== 'A') sub = 'A'
      cods.push(v)
      continue
    }
    if (!cods.length) cods.push(104)
    if (sub === 'C') {
      const par = texto.slice(i, i + 2)
      if (/^\d\d$/.test(par)) {
        cods.push(+par)
        visivel += par
        i += 2
      } else i++
      continue
    }
    const c = texto.charCodeAt(i)
    if (c >= 32 && c < 128) {
      cods.push(c - 32)
      visivel += texto[i]
    }
    i++
  }
  return { texto: cods.map(c => '^' + String(c).padStart(3, '0')).join(''), visivel }
}
