import type { Codigo, Etiqueta, Fonte, Item, Linguagem } from './tipos'
import type { Papel } from './index'
import { acharCampos, trocarCampos } from './campos'
import { fontesEPL } from './epl'
import { medir } from './fontes'
import { ler, naEtiqueta, type Ponto } from './geral'
import { combinar, type Letra } from './letras'
import { hexa } from './zpl'

interface Pedido {
  src: string
  de: Linguagem
  para: Linguagem
  dpi: number
  papel: Papel
  valor: (campo: string) => string
}
export interface Conversao {
  texto: string
  notas: string[]
}

const CAP_ZPL = 0.711
const AMOSTRA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const NOME = { zpl: 'ZPL', dpl: 'DPL', epl: 'EPL' }
const VAREJO = ['ean13', 'ean8', 'upca', 'upce']

const ZPL_BARRA: Record<string, (r: string, h: number, n: string, a: string, c: Codigo) => string> = {
  ean13: (r, h, n, a) => `^BE${r},${h},${n},${a}`,
  ean8: (r, h, n, a) => `^B8${r},${h},${n},${a}`,
  upca: (r, h, n, a) => `^BU${r},${h},${n},${a}`,
  upce: (r, h, n, a) => `^B9${r},${h},${n},${a}`,
  code128: (r, h, n, a) => `^BC${r},${h},${n},${a},N,A`,
  'gs1-128': (r, h, n, a) => `^BC${r},${h},${n},${a},N,D`,
  code39: (r, h, n, a) => `^B3${r},N,${h},${n},${a}`,
  code93: (r, h, n, a) => `^BA${r},${h},${n},${a},N`,
  interleaved2of5: (r, h, n, a, c) => `^B2${r},${h},${n},${a},${c.dv ? 'Y' : 'N'}`,
  industrial2of5: (r, h, n, a) => `^BI${r},${h},${n},${a}`,
  iata2of5: (r, h, n, a) => `^BJ${r},${h},${n},${a}`,
  rationalizedCodabar: (r, h, n, a, c) => `^BK${r},N,${h},${n},${a},${c.texto[0]},${c.texto.at(-1)}`,
  code11: (r, h, n, a) => `^B1${r},N,${h},${n},${a}`,
  msi: (r, h, n, a) => `^BM${r},B,${h},${n},${a},N`,
  plessey: (r, h, n, a) => `^BP${r},N,${h},${n},${a}`,
}
const EPL_BARRA: Record<string, string> = {
  ean13: 'E30',
  ean8: 'E80',
  upca: 'UA0',
  upce: 'UE0',
  code128: '1',
  'gs1-128': '1E',
  code39: '3',
  code93: '9',
  interleaved2of5: '2',
  rationalizedCodabar: 'K',
  plessey: 'L',
  msi: 'M',
}
const DPL_BARRA: Record<string, string> = {
  ean13: 'f',
  ean8: 'g',
  upca: 'b',
  upce: 'c',
  code128: 'e',
  'gs1-128': 'W1i',
  code39: 'a',
  code93: 'o',
  interleaved2of5: 'd',
  rationalizedCodabar: 'i',
  plessey: 'k',
  industrial2of5: 'W1n',
  iata2of5: 'W1s',
  code11: 'W1g',
}

export const multDPL = (n: number) =>
  n < 10 ? String(Math.max(1, n)) : String.fromCharCode(55 + Math.min(35, n))

export function letrasDPL(dpi: number, max = 6) {
  const fs: [string, number, number, number][] = [
    ['1', 7, 13, 2],
    ['2', 10, 18, 2],
    ['3', 14, 27, 2],
    ['4', 18, 36, 3],
    ['5', 18, 52, 3],
  ]
  return combinar(
    fs.map(([cod, w, h, gap]) => ({ cod, w, h, gap })),
    (c, x, y) => `${c}${x}${y}`,
    dpi / 203,
    max,
  )
}
export function letrasEPL(dpi: number, max = 6) {
  return combinar(
    fontesEPL(dpi)
      .slice(0, 4)
      .map(([w, h, gap], i) => ({ cod: String(i + 1), w, h, gap })),
    (c, x, y) => `${c},${x},${y}`,
    dpi >= 600 ? 2 : 1,
    max,
  ).map(l => ({ ...l, alt: l.alt * 0.82 }))
}

export const alturaMaiuscula = (f: Fonte) => f.tam * (f.familia === 'mono' ? 0.73 : CAP_ZPL)

interface Molde {
  linha: number
  texto: string
  usado: boolean
}

/** Os textos como estão no código, ainda com os <campos>. */
function acharMoldes(src: string, lg: Linguagem): Molde[] {
  const out: Molde[] = []
  const por = (linha: number, texto: string) => out.push({ linha, texto, usado: false })
  if (lg === 'zpl') {
    const utf8 = /\^CI(28|29|30)/i.test(src)
    for (const m of src.matchAll(/\^F[DV]([^^~]*)/gi)) {
      const antes = src.slice(0, m.index),
        marca = antes.slice(antes.toUpperCase().lastIndexOf('^FS') + 1).match(/\^FH([^^~\s]?)/i)
      const t = m[1].replace(/[\r\n]/g, '')
      por(antes.split('\n').length - 1, marca ? hexa(t, marca[1] || '_', utf8) : t)
    }
    return out
  }
  src.split('\n').forEach((l, n) => {
    const m = l.match(lg === 'epl' ? /"((?:\\.|[^"\\])*)"/ : /^[1-4](?:W\w{2}|[^W]).{5}\d{8}(.*)$/)
    if (m) por(n, lg === 'epl' ? m[1].replace(/\\(.)/g, '$1') : m[1])
  })
  return out
}

export function converter({ src, de, para, dpi, papel, valor }: Pedido): Conversao {
  const valores = Object.fromEntries(acharCampos(src).map(c => [c, valor(c)]))
  const trocar = (s: string) => trocarCampos(s, valores)
  const H = (papel.alt / 25.4) * dpi
  const largTotal = papel.margem * 2 + papel.colunas * papel.larg + (papel.colunas - 1) * papel.vao
  const W = Math.round((Math.min(104, largTotal) / 25.4) * dpi)
  const moldes = acharMoldes(src, de)
  const notas = new Map<string, Set<number>>()
  const nota = (t: string, linha?: number) => {
    const s = notas.get(t) ?? new Set<number>()
    if (linha !== undefined) s.add(linha + 1)
    notas.set(t, s)
  }

  const molde = (it: Item): string => {
    const daLinha = moldes.filter(m => m.linha === it.linha && !m.usado)
    const igual = (a: string) => a.trim().toLowerCase() === it.conteudo.trim().toLowerCase()
    const acha = daLinha.find(m => igual(trocar(m.texto)))
    if (acha) {
      acha.usado = true
      return acha.texto
    }
    // Fonte escalável do DPL: o tamanho vem colado antes do texto.
    for (const m of daLinha) {
      const i = trocar(m.texto).length - it.conteudo.length
      if (i > 0 && !m.texto.slice(0, i).includes('<') && igual(trocar(m.texto.slice(i)))) {
        m.usado = true
        return m.texto.slice(i)
      }
    }
    if (it.desenho.t !== 'texto' && daLinha[0]) {
      daLinha[0].usado = true
      return daLinha[0].texto
    }
    return it.conteudo
  }

  // ---- escreve um comando e confere onde ele caiu, pra acertar a posição
  const envolver = (s: string) =>
    para === 'zpl' ? `^XA^CI28\n${s}\n^XZ` : para === 'epl' ? `N\n${s}\nP1` : `<STX>L\nD11\n${s}\nE`
  const colocar = (
    escrever: (x: number, y: number) => string,
    tipo: Item['desenho']['t'],
    ref: (it: Item) => Ponto,
    alvo: Ponto,
  ) => {
    const px = dpi,
      py = H - Math.max(1, Math.floor(H / dpi)) * dpi
    const et = ler(trocar(envolver(escrever(px, py))), para, dpi)[0]
    const it = et?.itens.find(i => i.desenho.t === tipo)
    if (!it) return null
    const p = naEtiqueta(it, et, H, ref(it))
    const prova = para === 'dpl' ? py : Math.max(0, Math.round(py))
    return escrever(alvo.x - (p.x - px), alvo.y - (p.y - prova))
  }
  const cem = (pontos: number, casas: number) =>
    String(Math.max(0, Math.min(10 ** casas - 1, Math.round((pontos / dpi) * 100)))).padStart(casas, '0')
  const int = (v: number) => Math.max(0, Math.round(v))
  const giro = (it: Item) =>
    para === 'zpl' ? 'NRIB'[it.rot / 90] : para === 'epl' ? String(it.rot / 90) : String(it.rot / 90 + 1)
  const dpl = (it: Item, meio: string, x: number, y: number, fim: string) =>
    `${giro(it)}${meio}${cem(H - y, 4)}${cem(x, 4)}${fim}`
  const inverter = (it: Item, s: string) => {
    if (it.modo !== 'inverte') return s
    if (para === 'zpl') return s.replace(/^(\^FO[^^]*)/, '$1^FR')
    if (para === 'dpl') return `A1\n${s}\nA2`
    return s.replace(/^(A[^"]*),N,"/, '$1,R,"')
  }
  const fd = (t: string) =>
    /[\^~]/.test(t)
      ? `^FH_^FD${t.replace(/[\^~_]/g, c => '_' + c.charCodeAt(0).toString(16).toUpperCase())}^FS`
      : `^FD${t}^FS`
  const aspas = (t: string) => t.replace(/[\\"]/g, '\\$&')

  // ---- textos
  function texto(it: Item, et: Etiqueta): string[] {
    const d = it.desenho
    if (d.t !== 'texto') return []
    const bruto = molde(it),
      temCampo = acharCampos(bruto).length > 0
    if (para !== 'zpl' && /[^\x00-\x7f]/.test(trocar(bruto)))
      nota(`Tem acento. No ${NOME[para]} ele depende da configuração da impressora.`, it.linha)
    if (temCampo && d.linhas.length > 1)
      nota(
        `No ${NOME[para]} o texto não quebra sozinho. O que vinha em várias linhas agora sai em uma só.`,
        it.linha,
      )
    const linhas = temCampo
      ? [{ ...d.linhas[0], texto: bruto.replace(/\\&/g, ' ') }]
      : d.linhas.filter(l => l.texto.trim())
    const capS = alturaMaiuscula(d.fonte)

    return linhas.flatMap(l => {
      const real = trocar(l.texto)
      const regua = temCampo ? AMOSTRA : real
      const largS = medir(regua, d.fonte) / [...regua].length
      const largReal = medir(real, d.fonte)
      const sobra = it.w - largReal
      const lado = sobra < 4 || l.x < 2 ? 0 : Math.abs(l.x - sobra) < 2 ? 1 : 0.5
      if (temCampo && lado && de === 'zpl')
        nota(
          `Era centralizado ou à direita. No ${NOME[para]} a posição fica fixa: teste com texto comprido.`,
          it.linha,
        )
      const alvo = naEtiqueta(it, et, H, { x: l.x + largReal * lado, y: l.base - capS / 2 })

      let escrever: (x: number, y: number) => string
      if (para === 'zpl') {
        const h = Math.max(10, Math.round(capS / CAP_ZPL))
        const base =
          medir(regua, { familia: 'condensada', tam: h, peso: 700, escalaX: 0.99 }) / [...regua].length
        const w = Math.round(h * Math.max(0.6, Math.min(1.35, largS / base)))
        escrever = (x, y) => `^FO${int(x)},${int(y)}^A0${giro(it)},${h},${w}${fd(l.texto)}`
      } else {
        const c = letraParecida(para === 'dpl' ? letrasDPL(dpi) : letrasEPL(dpi), capS, largS)
        if (Math.abs(Math.log(c.alt / capS)) > 0.28)
          nota(`A letra mudou de tamanho: o ${NOME[para]} só tem alguns tamanhos fixos.`, it.linha)
        escrever =
          para === 'epl'
            ? (x, y) => `A${int(x)},${int(y)},${giro(it)},${c.cod},N,"${aspas(l.texto)}"`
            : (x, y) => dpl(it, `${c.cod}000`, x, y, l.texto)
      }
      const s = colocar(
        escrever,
        'texto',
        n => {
          const e = n.desenho as typeof d
          return { x: n.w * lado, y: e.linhas[0].base - alturaMaiuscula(e.fonte) / 2 }
        },
        alvo,
      )
      return s ? [inverter(it, s)] : []
    })
  }

  // ---- códigos de barras
  function barras(it: Item, et: Etiqueta): string[] {
    const d = it.desenho
    if (d.t !== 'barras') return []
    const c = d.codigo,
      dado = limparDado(molde(it), c, it)
    const suporta =
      para === 'zpl' ? ZPL_BARRA[c.tipo] : para === 'epl' ? EPL_BARRA[c.tipo] : DPL_BARRA[c.tipo]
    if (!suporta || (c.tipo === 'msi' && para === 'dpl')) {
      nota(`${it.tipo} não existe no ${NOME[para]} e ficou de fora.`, it.linha)
      return []
    }
    const alt = Math.round(d.altura),
      alvo = naEtiqueta(it, et, H, { x: it.w / 2, y: alt / 2 })
    const deitado = it.rot % 180 !== 0
    const cabia = deitado ? alvo.y - it.w / 2 >= -1 && alvo.y + it.w / 2 <= H + 1 : alvo.x + it.w / 2 <= W + 1
    let fina = c.fina
    let larga = Math.max(fina + 1, c.larga)
    const monta = (): ((x: number, y: number) => string) => {
      const n = c.legenda ? 'Y' : 'N'
      if (para === 'zpl') {
        const t = c.tipo === 'gs1-128' && trocar(dado)[0] !== '(' ? '(01)' + dado : dado
        const razao = Math.max(2, Math.min(3, larga / fina))
        return (x, y) =>
          `^FO${int(x)},${int(y)}^BY${fina},${+razao.toFixed(1)}${ZPL_BARRA[c.tipo](giro(it), alt, n, c.acima ? 'Y' : 'N', c)}${fd(t)}`
      }
      if (para === 'epl') {
        const tipo = c.tipo === 'interleaved2of5' && c.dv ? '2C' : EPL_BARRA[c.tipo]
        return (x, y) =>
          `B${int(x)},${int(y)},${giro(it)},${tipo},${fina},${larga},${alt},${c.legenda ? 'B' : 'N'},"${aspas(dado)}"`
      }
      const id = c.tipo === 'interleaved2of5' && c.dv ? 'j' : DPL_BARRA[c.tipo]
      const duas = !VAREJO.includes(c.tipo) && !/128|93/.test(c.tipo)
      return (x, y) =>
        dpl(it, `${id}${multDPL(duas ? larga : fina)}${multDPL(fina)}${cem(alt, 3)}`, x, y, dado)
    }
    const meio = (n: Item) => ({ x: n.w / 2, y: alt / 2 })
    let s: string | null = null
    for (; fina >= 1; fina--, larga = Math.max(fina + 1, Math.round((c.larga / c.fina) * fina))) {
      s = colocar(monta(), 'barras', meio, alvo)
      if (!s) break
      const nova = ler(trocar(envolver(s)), para, dpi)[0]?.itens.find(i => i.desenho.t === 'barras')
      if (!nova || !cabia) break
      const a = naEtiqueta(nova, { ...et, origem: para === 'dpl' ? 'baixo' : 'topo' }, H, { x: 0, y: 0 }),
        b = naEtiqueta(nova, { ...et, origem: para === 'dpl' ? 'baixo' : 'topo' }, H, { x: nova.w, y: 0 })
      const ini = deitado ? Math.min(a.y, b.y) : Math.min(a.x, b.x),
        fim = deitado ? Math.max(a.y, b.y) : Math.max(a.x, b.x)
      if (nova.w <= it.w * 1.03 || (ini >= -1 && fim <= (deitado ? H : W) + 1)) break
      if (fina === 1) break
    }
    if (!s) {
      nota(`${it.tipo} não deu pra converter. Confira o conteúdo.`, it.linha)
      return []
    }
    if (c.tipo === 'gs1-128')
      nota('GS1-128: cada linguagem escreve os grupos de um jeito. Teste no leitor.', it.linha)
    const out = [inverter(it, s)]
    if (c.legenda && para === 'dpl') out.push(...numero(it, et, dado, alt))
    return out
  }

  /** No DPL o número de baixo vira um texto separado, pra dar pra escolher onde fica. */
  function numero(it: Item, et: Etiqueta, dado: string, alt: number): string[] {
    const d = it.desenho
    if (d.t !== 'barras' || !d.legenda || !d.fonte) return []
    const real = trocar(dado),
      espaco = VAREJO.includes(d.codigo.tipo) ? 9 * d.codigo.fina : it.h - alt
    const cap = Math.max(10, Math.min(espaco - 3, alturaMaiuscula(d.fonte)))
    const c = letrasDPL(dpi)
      .filter(l => l.passo * real.length <= it.w * 1.05)
      .sort((a, b) => Math.abs(a.alt - cap) - Math.abs(b.alt - cap))[0]
    if (!c) return []
    const acima = d.codigo.acima
    const s = colocar(
      (x, y) => dpl(it, `${c.cod}000`, x, y, dado),
      'texto',
      n => ({ x: n.w / 2, y: n.h / 2 }),
      naEtiqueta(it, et, H, { x: it.w / 2, y: acima ? -3 - c.alt / 2 : alt + 4 + c.alt / 2 }),
    )
    return s ? [s] : []
  }

  function limparDado(t: string, c: Codigo, it: Item) {
    t = t.trim()
    if (c.tipo === 'code128' || c.tipo === 'gs1-128') {
      const fnc = de === 'zpl' ? />8/ : de === 'dpl' ? /&F/ : /$^/
      if (fnc.test(t))
        nota('O Code 128 tinha um código especial (FNC1) que não passou. Teste no leitor.', it.linha)
      if (de === 'zpl') t = t.replace(/>[2-9:;]/g, '').replace(/>0/g, '>')
      if (de === 'dpl') t = t.replace(/&[@-I]/g, '')
    }
    if (c.tipo === 'code39') t = t.replace(/^\*|\*$/g, '')
    if (c.tipo === 'rationalizedCodabar') {
      t = t.replace(/^[A-D]|[A-D]$/gi, '')
      if (para !== 'zpl' && !/^[A-D].*[A-D]$/i.test(trocar(t))) t = c.texto[0] + t + c.texto.at(-1)
    }
    return t
  }

  // ---- QR Code, DataMatrix e afins
  function matriz(it: Item, et: Etiqueta): string[] {
    const d = it.desenho
    if (d.t !== 'matriz') return []
    const c = d.codigo
    if (!c) {
      nota(`Imagem não passa pro ${NOME[para]}. Grave o logo na impressora e chame por lá.`, it.linha)
      return []
    }
    let t = molde(it)
    if (de === 'zpl' && c.tipo === 'qrcode') t = t.replace(/^([HQML]?A,|[HQML]?M,[NABK])/i, '')
    const m = Math.max(1, Math.round(d.mx)),
      my = Math.max(1, Math.round(d.my)),
      ecc = (c.ecc ?? 'M').toUpperCase()
    const g = para === 'zpl' ? giro(it) : ''
    const opcoes: Record<string, Record<Linguagem, (x: number, y: number) => string>> = {
      qrcode: {
        zpl: (x, y) => `^FO${int(x)},${int(y)}^BQN,2,${Math.min(10, m)}^FD${ecc}A,${t}^FS`,
        epl: (x, y) => `b${int(x)},${int(y)},Q,m2,s${m},e${ecc},"${aspas(t)}"`,
        dpl: (x, y) => dpl(it, `W1d${multDPL(m)}${multDPL(m)}000`, x, y, t),
      },
      datamatrix: {
        zpl: (x, y) => `^FO${int(x)},${int(y)}^BX${g},${m},200${fd(t)}`,
        epl: (x, y) => `b${int(x)},${int(y)},D,h${m},"${aspas(t)}"`,
        dpl: (x, y) => dpl(it, `W1c${multDPL(m)}${multDPL(m)}000`, x, y, t),
      },
      azteccode: {
        zpl: (x, y) => `^FO${int(x)},${int(y)}^BO${g},${m}${fd(t)}`,
        epl: (x, y) => `b${int(x)},${int(y)},A,d${m},"${aspas(t)}"`,
        dpl: (x, y) => dpl(it, `W1f${multDPL(m)}${multDPL(m)}000`, x, y, t),
      },
      pdf417: {
        zpl: (x, y) => `^FO${int(x)},${int(y)}^BY${m}^B7${g},${my}${fd(t)}`,
        epl: (x, y) => `b${int(x)},${int(y)},P,700,700,x${m},y${my},"${aspas(t)}"`,
        dpl: (x, y) => dpl(it, `z${multDPL(m)}${multDPL(my)}000`, x, y, t),
      },
    }
    const s =
      opcoes[c.tipo] &&
      colocar(
        opcoes[c.tipo][para],
        'matriz',
        n => ({ x: n.w / 2, y: n.h / 2 }),
        naEtiqueta(it, et, H, { x: it.w / 2, y: it.h / 2 }),
      )
    if (!s) {
      nota(`${it.tipo} não deu pra converter pro ${NOME[para]}.`, it.linha)
      return []
    }
    if (it.rot && para === 'epl') nota(`${it.tipo} não gira no EPL: saiu na posição normal.`, it.linha)
    nota(`${it.tipo}: o tamanho pode mudar um pouco. Teste no leitor.`, it.linha)
    return [inverter(it, s)]
  }

  // ---- linhas, caixas e círculos
  function forma(it: Item, et: Etiqueta): string[] {
    const d = it.desenho
    const deitado = it.rot % 180 !== 0,
      w = Math.max(1, Math.round(deitado ? it.h : it.w)),
      h = Math.max(1, Math.round(deitado ? it.w : it.h))
    const c = naEtiqueta(it, et, H, { x: it.w / 2, y: it.h / 2 }),
      x = c.x - w / 2,
      y = c.y - h / 2
    const cor = it.modo === 'branco' ? ',W' : ''
    if (d.t === 'caixa') {
      const cheia = d.esp >= Math.min(w, h) / 2
      const esp = Math.max(1, Math.round(d.esp))
      if (d.raio > 0 && para !== 'zpl') nota(`Canto arredondado vira canto reto no ${NOME[para]}.`, it.linha)
      if (it.modo === 'branco' && para === 'dpl') {
        nota('Área branca por cima de outra coisa não existe no DPL e ficou de fora.', it.linha)
        return []
      }
      if (para === 'zpl')
        return [inverter(it, `^FO${int(x)},${int(y)}^GB${w},${h},${cheia ? Math.min(w, h) : esp}${cor}^FS`)]
      if (para === 'epl') {
        if (cheia) return [`L${it.modo === 'inverte' ? 'E' : cor ? 'W' : 'O'}${int(x)},${int(y)},${w},${h}`]
        return [`X${int(x)},${int(y)},${esp},${int(x + w)},${int(y + h)}`]
      }
      const grande = Math.max(w, h) / dpi >= 9.99,
        q = grande ? 4 : 3,
        min = (v: number) => String(Math.max(1, +cem(v, q))).padStart(q, '0')
      const pos = `1X11000${cem(H - y - h, 4)}${cem(x, 4)}`
      return [
        inverter(
          it,
          cheia
            ? `${pos}${grande ? 'l' : 'L'}${min(w)}${min(h)}`
            : `${pos}${grande ? 'b' : 'B'}${min(w)}${min(h)}${min(esp)}${min(esp)}`,
        ),
      ]
    }
    if (d.t === 'elipse' && para === 'zpl')
      return [inverter(it, `^FO${int(x)},${int(y)}^GE${w},${h},${Math.round(Math.min(d.esp, w / 2))}^FS`)]
    if (d.t === 'elipse' && para === 'dpl' && Math.abs(w - h) < 3 && d.esp < w / 4)
      return [`1X11000${cem(H - c.y, 4)}${cem(c.x, 4)}C0010001${cem(w / 2, 4)}`]
    nota(`${it.tipo} não existe no ${NOME[para]} e ficou de fora.`, it.linha)
    return []
  }

  const ets = ler(trocar(src), de, dpi)
  const partes = ets.map(et => {
    moldes.forEach(m => (m.usado = false))
    if (et.invertida) nota('A etiqueta original saía de ponta-cabeça. Configure isso na impressora.')
    const linhas = et.itens.flatMap(it => {
      const t = it.desenho.t
      if (t === 'texto') return texto(it, et)
      if (t === 'barras') return barras(it, et)
      if (t === 'matriz') return matriz(it, et)
      if (t !== 'erro') return forma(it, et)
      nota('Código de barras inválido ficou de fora.', it.linha)
      return []
    })
    const corpo = linhas.join('\n')
    if (para === 'zpl')
      return `^XA\n^CI28\n^PW${W}\n^LL${Math.round(H)}\n\n${corpo}\n\n${et.quantidade > 1 ? `^PQ${et.quantidade}\n` : ''}^XZ\n`
    if (para === 'epl')
      return `N\nq${W}\nQ${Math.round(H)},${Math.round((papel.vaoV / 25.4) * dpi)}\nS2\nD9\n\n${corpo}\n\nP${et.quantidade}\n`
    return `<STX>L\nD11\nH12\nPC\n${corpo}\n${et.quantidade > 1 ? `Q${String(et.quantidade).padStart(4, '0')}\n` : ''}E\n`
  })
  const saida = partes.join('\n')
  const perdidos = acharCampos(src).filter(c => !acharCampos(saida).includes(c))
  if (perdidos.length)
    nota(
      `${perdidos.map(c => `<${c}>`).join(', ')} ${perdidos.length > 1 ? 'ficaram' : 'ficou'} de fora. Posição ou quantidade que vinha do sistema virou número fixo.`,
    )
  return {
    texto: saida,
    notas: [...notas].map(([t, l]) =>
      l.size
        ? `${t} (${l.size > 1 ? 'linhas' : 'linha'} ${[...l].sort((a, b) => a - b).join(', ')} do original)`
        : t,
    ),
  }
}

function letraParecida(lista: Letra[], cap: number, larg: number) {
  const nota = (l: Letra) =>
    Math.abs(Math.log(l.alt / cap)) +
    1.2 * Math.abs(Math.log(l.passo / larg)) +
    (l.passo > larg * 1.08 ? 0.6 : 0)
  return lista.reduce((a, b) => (nota(b) < nota(a) ? b : a))
}
