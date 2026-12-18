import { acharCampos, trocarCampos } from './campos'
import { converter, type Conversao, alturaMaiuscula, letrasDPL, letrasEPL, multDPL } from './converter'
import { ler } from './geral'
import { areasDe, conferir, type Papel } from './index'
import { imprimir, type Caixa } from './render'
import type { Item, Linguagem } from './tipos'

interface Faixa {
  x: number
  w: number
}
interface Pedido {
  src: string
  lg: Linguagem
  dpi: number
  papel: Papel
  girar: boolean
  valor: (campo: string) => string
  /** [etiqueta, item] */
  alvos: [number, number][]
  // Arrasto com o mouse: só move, em pontos.
  arrasto?: { dx: number; dy: number }
}
export interface Correcao {
  texto: string
  motivo: string
}

const FOLGA_MM = 0.5
const LETRA_MINIMA_MM = 1.2
const ESCALAS = [0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5]

/** Tenta mover e diminuir até caber. Só aceita se nada piorar no resto da etiqueta. */
export function corrigir({ src, lg, dpi, papel, girar, valor, alvos, arrasto }: Pedido): Correcao {
  const valores = Object.fromEntries(acharCampos(src).map(c => [c, valor(c)]))
  const mm = (v: number) => (v / 25.4) * dpi
  const W = mm(papel.margem * 2 + papel.colunas * papel.larg + (papel.colunas - 1) * papel.vao),
    H = mm(papel.alt)
  const folga = mm(FOLGA_MM)

  const avaliar = (s: string, e: number) => {
    const ets = ler(trocarCampos(s, valores), lg, dpi),
      et = ets[e]
    if (!et) return null
    const imp = imprimir(et, W, H, girar),
      r = conferir(et, imp, papel, dpi)
    return {
      et,
      cortados: r.cortados,
      problemas: [...r.avisos, ...et.avisos].filter(a => a.nivel !== 'info').length,
      caixa: (i: number): Caixa => imp.tinta[i] ?? imp.caixas[i],
      gira: girar !== et.invertida,
    }
  }
  type Estado = NonNullable<ReturnType<typeof avaliar>>
  const batidas = (a: Estado, i: number) => {
    const c = a.caixa(i)
    return a.et.itens.reduce((s, o, j) => {
      if (j === i || o.tipo === 'Caixa' || o.modo !== 'preto') return s
      const t = a.caixa(j)
      const w = Math.min(c.x + c.w, t.x + t.w) - Math.max(c.x, t.x),
        h = Math.min(c.y + c.h, t.y + t.h) - Math.max(c.y, t.y)
      return w > 0 && h > 0 ? s + w * h : s
    }, 0)
  }
  // Texto comprido invade a coluna do lado: vale a coluna onde ele começa.
  const areaDe = (c: Caixa) => {
    const as = areasDe(papel, dpi),
      longe = (q: Faixa, x: number) => Math.abs(q.x + q.w / 2 - x)
    return (
      as.find(q => c.x >= q.x - 2 && c.x < q.x + q.w) ??
      as.reduce((m, q) => (longe(q, c.x + c.w / 2) < longe(m, c.x + c.w / 2) ? q : m))
    )
  }

  let motivo = ''
  if (arrasto) {
    const [e, i] = alvos[0],
      et = ler(trocarCampos(src, valores), lg, dpi)[e],
      it = et?.itens[i],
      onde = it && achar(it, e, i)
    if (!onde) return { texto: src, motivo: 'Não achei a posição desse item no código.' }
    const s = girar !== et.invertida ? -1 : 1
    const novo = mover(src.slice(onde[0], onde[1]), Math.round(arrasto.dx) * s, Math.round(arrasto.dy) * s)
    if (novo === null) return { texto: src, motivo: 'A posição vem do sistema (<campo>). Ajuste lá.' }
    return { texto: src.slice(0, onde[0]) + novo + src.slice(onde[1]), motivo: '' }
  }
  for (const [e, i] of alvos) {
    const antes = avaliar(src, e)
    if (!antes?.cortados.has(i)) continue
    const it = antes.et.itens[i],
      onde = achar(it, e, i)
    if (!onde) {
      motivo = 'Não achei a posição desse item no código.'
      continue
    }
    const trecho = src.slice(onde[0], onde[1]),
      por = (t: string) => src.slice(0, onde[0]) + t + src.slice(onde[1])
    const bateAntes = batidas(antes, i) + 30,
      area = areaDe(antes.caixa(i))
    let certo: string | null = null,
      preso = false
    for (const v of variantes(trecho, it, area, por)) {
      const a = avaliar(v.todo, e)
      if (!a || a.et.itens.length !== antes.et.itens.length) continue
      const c = a.caixa(i)
      if (c.w > area.w || c.h > H) continue
      const fx = Math.min(folga, (area.w - c.w) / 2),
        fy = Math.min(folga, (H - c.h) / 2)
      const ir = (p: number, t: number, ini: number, fim: number) =>
        p < ini ? ini - p : p + t > fim ? fim - t - p : 0
      const sai = a.cortados.has(i)
      const dx = sai ? ir(c.x, c.w, area.x + fx, area.x + area.w - fx) : 0,
        dy = sai ? ir(c.y, c.h, fy, H - fy) : 0
      const s = a.gira ? -1 : 1
      const novo = dx || dy ? mover(v.trecho, dx * s, dy * s) : v.trecho
      if (novo === null) {
        preso = true
        continue
      }
      const todo = v.montar(novo),
        b = avaliar(todo, e)
      if (
        b &&
        !b.cortados.has(i) &&
        b.cortados.size < antes.cortados.size &&
        b.problemas < antes.problemas &&
        batidas(b, i) <= bateAntes
      ) {
        certo = todo
        break
      }
    }
    if (certo) src = certo
    else motivo = explicar(antes, i, area, preso)
  }
  return { texto: src, motivo }

  function explicar(a: Estado, i: number, area: Faixa, preso: boolean) {
    const it = a.et.itens[i]
    if (preso) return 'A posição vem do sistema (<campo>). Ajuste lá.'
    if (it.desenho.t !== 'texto' || it.rot)
      return 'Não cabe sem bater em outra coisa. Aumente o papel ou tire algo do lado.'
    const c = a.caixa(i)
    const fim = a.et.itens.reduce((m, _, j) => {
      const t = a.caixa(j)
      return j !== i && t.x > c.x + 2 && t.y < c.y + c.h && t.y + t.h > c.y ? Math.min(m, t.x) : m
    }, area.x + area.w)
    if (c.w <= fim - c.x) return 'Não cabe sem bater em outra coisa. Aumente o papel ou tire algo do lado.'
    const n = Math.floor((fim - c.x) / (c.w / [...it.conteudo].length))
    return `Comprido demais, nem com letra menor cabe.${n > 0 ? ` Com a letra de agora cabem umas ${n} letras.` : ''}`
  }

  /** Onde esse item está escrito no código. */
  function achar(it: Item, e: number, i: number): [number, number] | null {
    if (lg !== 'zpl') {
      const ls = src.split('\n'),
        ini = ls.slice(0, it.linha).reduce((s, l) => s + l.length + 1, 0)
      return ls[it.linha] === undefined ? null : [ini, ini + ls[it.linha].length]
    }
    const linhaDe = (p: number) => src.slice(0, p).split('\n').length - 1
    const lista = [...src.matchAll(/\^F[OT][^]*?\^FS/gi)]
      .filter(m => {
        const p = m[0].search(/\^(F[DV]|G[BCEDF]|XG|SN)/i)
        return p >= 0 && linhaDe(m.index + p) === it.linha
      })
      .map((m): [number, number] => [m.index, m.index + m[0].length])
    if (lista.length < 2) return lista[0] ?? null
    return (
      lista.find(([a, b]) => {
        const m = mover(src.slice(a, b), 7, 0)
        const n = m && ler(trocarCampos(src.slice(0, a) + m + src.slice(b), valores), lg, dpi)[e]?.itens[i]
        return n && Math.abs(n.x - it.x) > 3
      }) ?? null
    )
  }

  function mover(t: string, dx: number, dy: number): string | null {
    const longe = (v: number) => (v > 0 ? Math.ceil(v) : Math.floor(v))
    if (lg === 'dpl') {
      const m = t.match(/^([1-4](?:W\w{2}|[^W]).{5})(\d{4})(\d{4})(.*)$/)
      if (!m) return null
      const un = (src.split('\n').some(l => /^(<STX>|\x02)?m\s*$/.test(l)) ? 254 : 100) / dpi
      const p = (v: number) => String(Math.max(0, v)).padStart(4, '0')
      return m[1] + p(+m[2] - longe(dy * un)) + p(+m[3] + longe(dx * un)) + m[4]
    }
    const soma = (v: string, d: number) => {
      if (v.includes('<')) return Math.abs(d) < 0.5 ? v : null
      return String(Math.max(0, Math.round((parseFloat(v) || 0) + longe(d))))
    }
    const re =
      lg === 'zpl'
        ? /^(\^F[OT])([^,^~]*)(?:,([^,^~]*))?/i
        : /^(\s*(?:L[OEW]|[ABbX]))(<\w+>|-?\d+),(<\w+>|-?\d+)/
    const m = t.match(re)
    if (!m) return null
    const x = soma(m[2], dx),
      y = soma(m[3] ?? '0', dy)
    if (x === null || y === null) return null
    let resto = t.slice(m[0].length)
    if (/^\s*X/.test(m[1]))
      resto = resto.replace(
        /^(,\d+,)(\d+),(\d+)/,
        (_, a, x2, y2) => `${a}${+x2 + longe(dx)},${+y2 + longe(dy)}`,
      )
    return `${m[1]}${x},${y}${resto}`
  }

  interface Variante {
    trecho: string
    todo: string
    montar: (t: string) => string
  }
  function* variantes(t: string, it: Item, area: Faixa, por: (t: string) => string): Generator<Variante> {
    const d = it.desenho,
      vistos = new Set<string>()
    const pronta = function* (v: string | null, montar = por) {
      if (v === null || vistos.has(v)) return
      vistos.add(v)
      yield { trecho: v, todo: montar(v), montar }
    }
    yield* pronta(t)
    if (d.t === 'texto') {
      const cap = alturaMaiuscula(d.fonte)
      for (const k of ESCALAS) if (cap * k >= mm(LETRA_MINIMA_MM)) yield* pronta(letraMenor(t, it, k, area))
    }
    if (d.t === 'barras') {
      const fina = d.codigo.fina,
        minima = Math.min(fina, dpi < 250 ? 2 : dpi < 500 ? 3 : 5)
      for (let f = fina; f >= minima; f--)
        for (const k of [1, 0.85, 0.7, 0.55]) {
          const r = barraMenor(t, f, Math.round(d.codigo.larga * (f / fina)), Math.round(d.altura * k))
          if (r) yield* pronta(r.trecho, n => r.arrumar(por(n), n))
        }
    }
    if (d.t === 'matriz' && d.codigo)
      for (let m = Math.round(d.mx) - 1; m >= 2; m--) yield* pronta(matrizMenor(t, m))
    if (d.t === 'caixa' && !it.rot)
      yield* pronta(formaMenor(t, Math.min(it.w, area.w - 2 * folga), Math.min(it.h, H - 2 * folga)))
  }

  function letraMenor(t: string, it: Item, k: number, area: Faixa): string | null {
    const d = it.desenho
    if (d.t !== 'texto') return null
    if (lg === 'zpl') {
      const antes = src.slice(0, src.indexOf(t)),
        cf = [...antes.matchAll(/\^CF([0-9A-Z])/gi)].pop()?.[1] ?? '0'
      const h0 = Math.round(d.fonte.familia === 'condensada' ? d.fonte.tam : it.h),
        w0 = Math.round(h0 * (d.fonte.familia === 'condensada' ? d.fonte.escalaX / 0.99 : 0.6))
      const m = t.match(/\^A([0-9A-Z@])([NRIB]?)(?:,(\d*))?(?:,(\d*))?/i)
      const menor = (v: number) => Math.max(10, Math.round(v * k))
      let r: string
      if (m) {
        const h = +(m[3] || 0),
          w = +(m[4] || 0)
        r = t.replace(m[0], `^A${m[1]}${m[2]},${menor(h || w || h0)}${w ? `,${menor(w)}` : ''}`)
      } else r = t.replace(/^(\^F[OT][^^]*)/i, `$1^A${cf}${'NRIB'[it.rot / 90]},${menor(h0)},${menor(w0)}`)
      return r.replace(/\^FB(\d+)/i, (_, w) => `^FB${Math.min(+w, Math.floor(area.w - 2 * folga))}`)
    }
    const cap = alturaMaiuscula(d.fonte),
      passo = (d.fonte.passo ?? cap) * 1
    const lista = (lg === 'dpl' ? letrasDPL(dpi) : letrasEPL(dpi)).filter(
      l => l.alt <= cap * 1.02 && l.passo <= passo * k + 0.1 && l.alt >= mm(LETRA_MINIMA_MM),
    )
    const c = lista.sort(
      (a, b) =>
        Math.abs(Math.log(a.alt / cap)) -
        Math.abs(Math.log(b.alt / cap)) +
        1.5 * (Math.abs(Math.log(a.passo / passo)) - Math.abs(Math.log(b.passo / passo))),
    )[0]
    if (!c) return null
    if (lg === 'epl') return t.replace(/^(\s*A[^,]*,[^,]*,[^,]*,)[^,]*,[^,]*,[^,]*/, `$1${c.cod}`)
    const dd = [...src.matchAll(/^D(\d)(\d)/gm)].pop()
    const vezes = dd ? [+dd[1] || 1, +dd[2] || 1] : dpi <= 203 ? [2, 2] : [1, 1]
    const [id, x, y] = [...c.cod].map(Number)
    if (x % vezes[0] || y % vezes[1] || !/^[1-4][0-8]/.test(t)) return null
    return `${t[0]}${id}${x / vezes[0]}${y / vezes[1]}${t.slice(4)}`
  }

  function barraMenor(t: string, fina: number, larga: number, alt: number) {
    const igual = (todo: string, _: string) => todo
    if (lg === 'epl') {
      const r = t.replace(
        /^(\s*B[^,]*,[^,]*,[^,]*,[^,]*,)[^,]*,[^,]*,[^,]*/,
        `$1${fina},${Math.max(fina + 1, larga)},${alt}`,
      )
      return { trecho: r, arrumar: igual }
    }
    if (lg === 'dpl') {
      const m = t.match(/^([1-4](?:W\w{2}|[^W]))(.)(.).{3}(.*)$/)
      const dd = [...src.matchAll(/^D(\d)/gm)].pop(),
        x = dd ? +dd[1] || 1 : dpi <= 203 ? 2 : 1
      if (!m || fina % x) return null
      const metrico = src.split('\n').some(l => /^(<STX>|\x02)?m\s*$/.test(l))
      const h = String(Math.floor((alt / dpi) * (metrico ? 254 : 100))).padStart(3, '0')
      return {
        trecho: `${m[1]}${multDPL(Math.max(1, Math.round(larga / x)))}${multDPL(fina / x)}${h}${m[4]}`,
        arrumar: igual,
      }
    }
    const b = t.match(/\^B([0-9A-XZ])([^^~]*)/i)
    if (!b) return null
    const p = b[2].split(','),
      onde = /^[3K1MP]$/i.test(b[1]) ? 2 : 1
    while (p.length <= onde) p.push('')
    p[onde] = String(alt)
    let r = t.replace(b[0], `^B${b[1]}${p.join(',')}`)
    const meu = t.match(/\^BY[^^~]*/i),
      antes = src.slice(0, src.indexOf(t)),
      vale = meu?.[0] ?? [...antes.matchAll(/\^BY[^^~]*/gi)].pop()?.[0] ?? '^BY2',
      razao = vale.slice(3).split(',').slice(1).join(',')
    const atual = parseFloat(vale.slice(3)) || 2
    if (fina === Math.round(atual)) return { trecho: r, arrumar: igual }
    const by = `^BY${fina}${razao ? ',' + razao : ''}`
    r = meu ? r.replace(meu[0], by) : r.replace(/^(\^F[OT][^^]*)/i, `$1${by}`)
    // O ^BY continua valendo pros próximos códigos: devolve o valor de antes.
    return {
      trecho: r,
      arrumar: (todo: string, n: string) => {
        const fim = todo.indexOf(n) + n.length,
          prox = todo.slice(fim).match(/\^F[OT][^]*?\^FS/gi) ?? []
        const depende = prox.find(f => /\^B[0-9A-XZ]/i.test(f))
        return depende && !/\^BY/i.test(depende) ? todo.slice(0, fim) + vale.trim() + todo.slice(fim) : todo
      },
    }
  }

  function matrizMenor(t: string, m: number): string | null {
    if (lg === 'epl') return /,[smhdx]\d+/.test(t) ? t.replace(/,([shdx])\d+/, `,$1${m}`) : null
    if (lg === 'dpl') return null
    if (/\^BQ/i.test(t)) return t.replace(/(\^BQ[^,^]*,[^,^]*,)\d*/i, `$1${m}`)
    if (/\^B[XO0]/i.test(t)) return t.replace(/(\^B[XO0][^,^]*,)\d*/i, `$1${m}`)
    return null
  }

  function formaMenor(t: string, w: number, h: number): string | null {
    w = Math.floor(w)
    h = Math.floor(h)
    if (lg === 'zpl') return /\^GB/i.test(t) ? t.replace(/\^GB\d*,\d*/i, `^GB${w},${h}`) : null
    if (lg === 'epl') {
      if (/^\s*L[OEW]/.test(t)) return t.replace(/^(\s*L[OEW][^,]*,[^,]*),\d+,\d+/, `$1,${w},${h}`)
      const m = t.match(/^\s*X(\d+),(\d+),(\d+),/)
      return m && `X${m[1]},${m[2]},${m[3]},${+m[1] + w},${+m[2] + h}`
    }
    const m = t.match(/^(.{15})([LlBb])(.*)$/)
    if (!m) return null
    const n = m[2] === m[2].toUpperCase() ? 3 : 4,
      metrico = src.split('\n').some(l => /^(<STX>|\x02)?m\s*$/.test(l))
    const q = (v: number) =>
      String(Math.max(1, Math.floor((v / dpi) * (metrico ? 254 : 100)))).padStart(n, '0')
    return m[1] + m[2] + q(w) + q(h) + m[3].slice(n * 2)
  }
}

/** Converte e já acerta o que passou a cortar por causa da troca de letra. */
export function passar(p: Parameters<typeof converter>[0]): Conversao {
  const r = converter(p)
  const valores = Object.fromEntries(acharCampos(p.src).map(c => [c, p.valor(c)]))
  const W =
      ((p.papel.margem * 2 + p.papel.colunas * p.papel.larg + (p.papel.colunas - 1) * p.papel.vao) / 25.4) *
      p.dpi,
    H = (p.papel.alt / 25.4) * p.dpi
  const cortes = (src: string, lg: Linguagem) =>
    ler(trocarCampos(src, valores), lg, p.dpi).flatMap((et, e) =>
      [...conferir(et, imprimir(et, W, H, false), p.papel, p.dpi).cortados].map((i): [number, number] => [
        e,
        i,
      ]),
    )
  if (cortes(p.src, p.de).length) return r
  const alvos = cortes(r.texto, p.para)
  if (!alvos.length) return r
  return { ...r, texto: corrigir({ ...p, src: r.texto, lg: p.para, girar: false, alvos }).texto }
}
