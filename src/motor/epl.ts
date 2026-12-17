import { ancorar, type Aviso, type Desenho, type Etiqueta, type Fonte, type Item, type Rot } from './tipos'
import { code128Manual, digitoEAN, linear, matriz } from './barras'

// Largura, altura e espaço, em pontos.
export const fontesEPL = (dpi: number): [number, number, number][] =>
  dpi < 250
    ? [
        [8, 12, 2],
        [10, 16, 2],
        [12, 20, 2],
        [14, 24, 2],
        [32, 48, 4],
      ]
    : [
        [12, 20, 0],
        [16, 28, 0],
        [20, 36, 0],
        [24, 44, 0],
        [48, 80, 0],
      ]

const BARRAS: Record<string, [string, string, number?, object?]> = {
  '3': ['code39', 'Code 39'],
  '3C': ['code39', 'Code 39', 0, { includecheck: true }],
  '9': ['code93', 'Code 93', 0, { includecheck: true }],
  '0': ['gs1-128', 'GS1-128'],
  '1': ['code128', 'Code 128'],
  '1A': ['code128', 'Code 128'],
  '1B': ['code128', 'Code 128'],
  '1C': ['code128', 'Code 128'],
  '1E': ['gs1-128', 'GS1-128'],
  K: ['rationalizedCodabar', 'Codabar'],
  E30: ['ean13', 'EAN-13', 12],
  E80: ['ean8', 'EAN-8', 7],
  UA0: ['upca', 'UPC-A', 11],
  UE0: ['upce', 'UPC-E'],
  '2': ['interleaved2of5', 'Intercalado 2 de 5'],
  '2C': ['interleaved2of5', 'Intercalado 2 de 5'],
  '2D': ['interleaved2of5', 'Intercalado 2 de 5'],
  L: ['plessey', 'Plessey'],
  M: ['msi', 'MSI'],
}
const IGNORAR =
  /^(S\d|O|o|Z[TB]|I\d|J[FB]|f\d|r[NY]|U|EI|EK|ES|GI|GK|GM|FI|FK|W|M\d|T[DS]|xa|C$|\^|c|PA|;|i\d|\?)/

function partes(s: string) {
  const i = s.indexOf('"'),
    nums = (i < 0 ? s : s.slice(0, i))
      .replace(/,$/, '')
      .split(',')
      .map(x => x.trim())
  let texto: string | null = null,
    fechou = true
  if (i >= 0) {
    let t = '',
      k = i + 1
    for (; k < s.length && s[k] !== '"'; k++) t += s[k] === '\\' && k + 1 < s.length ? s[++k] : s[k]
    texto = t
    fechou = k < s.length
  }
  return { nums, texto, fechou }
}

export function lerEPL(src: string, dpi: number): Etiqueta[] {
  const etiquetas: Etiqueta[] = [],
    FONTES = fontesEPL(dpi),
    esc = dpi >= 600 ? 2 : 1
  const modelos: Record<string, [string, number][]> = {}
  let itens: Item[] = [],
    avisos: Aviso[] = []
  let larg: number | undefined,
    alt: number | undefined,
    rx = 0,
    ry = 0,
    dens = 7,
    densTxt: string | undefined
  let gravando: [string, number][] | null = null,
    pendente = false,
    viuN = false

  const fechar = (q: number) => {
    if (itens.length || avisos.some(a => a.nivel !== 'info')) {
      if (!viuN)
        avisos.push({
          nivel: 'info',
          texto: 'Falta o N no começo, que limpa a etiqueta anterior. Confira se o sistema coloca sozinho.',
        })
      etiquetas.push({
        itens: [...itens],
        origem: 'topo',
        largura: larg,
        altura: alt,
        calor: Math.max(-1, Math.min(1, (dens - 7) / 9)),
        calorTexto: densTxt,
        quantidade: q,
        invertida: false,
        avisos,
      })
    }
    avisos = []
    pendente = false
  }

  const linha = (bruta: string, n: number) => {
    const l = bruta.replace(/^\s+/, '').replace(/\r/g, ''),
      s = l.trimEnd()
    if (!s || s[0] === ';') return
    const avisar = (nivel: Aviso['nivel'], texto: string) => avisos.push({ nivel, texto, linha: n })
    if (/^FE$/.test(s)) {
      gravando = null
      return
    }
    if (gravando) {
      gravando.push([bruta, n])
      return
    }
    let m: RegExpMatchArray | null
    if ((m = s.match(/^FS"([^"]*)"/))) {
      gravando = modelos[m[1]] = []
      return
    }
    if ((m = s.match(/^FR"([^"]*)"/))) {
      if (modelos[m[1]]) modelos[m[1]].forEach(([t, k]) => linha(t, k))
      else avisar('alerta', `O modelo "${m[1]}" está gravado na impressora, não no arquivo.`)
      return
    }
    if (s === 'N') {
      if (pendente) {
        avisar('alerta', 'Tem um N antes do P: o que veio antes foi apagado e não imprime.')
      }
      itens = []
      pendente = false
      viuN = true
      return
    }
    if ((m = s.match(/^P(\d+)?(?:,(\d+))?$/))) {
      fechar((+(m[1] ?? 1) || 1) * (+(m[2] ?? 1) || 1))
      return
    }
    if ((m = s.match(/^q(\d+)/))) {
      larg = +m[1] || undefined
      return
    }
    if ((m = s.match(/^Q(\d+)/))) {
      alt = +m[1] || undefined
      return
    }
    if ((m = s.match(/^R(\d+),(\d+)/))) {
      rx = +m[1]
      ry = +m[2]
      return
    }
    if ((m = s.match(/^D(\d+)$/))) {
      dens = +m[1]
      densTxt = s
      if (dens > 15) avisar('erro', `${s}: o calor do EPL vai só até D15.`)
      return
    }

    const por = (
      x: number,
      y: number,
      w: number,
      h: number,
      rot: Rot,
      desenho: Desenho,
      tipo: string,
      conteudo: string,
      modo: Item['modo'] = 'preto',
    ) => {
      itens.push({
        ...ancorar(x + rx, y + ry, w, h, rot, 0, 0),
        w,
        h,
        rot,
        desenho,
        tipo,
        conteudo,
        linha: n,
        modo,
      })
      pendente = true
    }
    const rotDe = (v: string) => ((+v % 4 || 0) * 90) as Rot

    if (/^A-?\d/.test(s)) {
      const { nums: p, texto, fechou } = partes(l.slice(1))
      if (texto === null) {
        avisar('erro', 'Falta o texto entre aspas.')
        return
      }
      if (!fechou) avisar('erro', 'Falta fechar as aspas.')
      if (p.length < 7) {
        avisar('erro', `O comando A precisa de 7 valores antes do texto e aqui tem ${p.length}.`)
        return
      }
      const f = FONTES[+p[3] - 1]
      if (!f && !/^[67]$/.test(p[3]))
        avisar('alerta', `A fonte "${p[3]}" é baixada na impressora. Aqui aparece uma parecida.`)
      const [fw, fh, gap] = (f ?? FONTES[3]).map(v => v * esc),
        mx = Math.max(1, +p[4] || 1),
        my = Math.max(1, +p[5] || 1)
      let t = texto
      if (p[3] === '5' && /[a-z]/.test(t)) {
        avisar('alerta', 'A fonte 5 só tem letra maiúscula e número.')
        t = t.toUpperCase()
      }
      if (/[^\x00-\x7f]/.test(t))
        avisar('info', 'Tem acento. No EPL ele depende do comando I (página de código), teste na impressora.')
      if (!t.trim()) return
      const h = fh * my,
        w = [...t].length * (fw + gap) * mx,
        cap = h * 0.82,
        tam = cap / 0.73
      const fonte: Fonte = {
        familia: 'mono',
        tam,
        peso: 500,
        escalaX: (fw * mx) / (tam * 0.6),
        passo: (fw + gap) * mx,
      }
      const letras: Desenho = { t: 'texto', fonte, linhas: [{ texto: t, x: 0, base: h * 0.88 }] }
      if (p[6]?.toUpperCase() === 'R') {
        por(+p[0], +p[1], w, h, rotDe(p[2]), { t: 'caixa', esp: 1e4, raio: 0 }, 'Fundo preto', '')
        por(+p[0], +p[1], w, h, rotDe(p[2]), letras, 'Texto', t, 'inverte')
      } else por(+p[0], +p[1], w, h, rotDe(p[2]), letras, 'Texto', t)
      return
    }

    if (/^B-?\d/.test(s)) {
      const { nums: p, texto, fechou } = partes(l.slice(1))
      if (texto === null) {
        avisar('erro', 'Falta o código entre aspas.')
        return
      }
      if (!fechou) avisar('erro', 'Falta fechar as aspas.')
      if (p.length < 8) {
        avisar('erro', `O comando B precisa de 8 valores antes do código e aqui tem ${p.length}.`)
        return
      }
      const def = BARRAS[p[3].toUpperCase()]
      if (!def) {
        avisar('alerta', `Código de barras "${p[3]}" ainda não é desenhado aqui.`)
        return
      }
      const [tipo, rotulo, digitos] = def,
        fina = Math.max(1, +p[4] || 2),
        larga = Math.max(fina + 1, +p[5] || fina * 2),
        altura = +p[6] || 50
      let t = texto.trim(),
        mostrar: string | undefined,
        extra: object = def[3] ?? {}
      try {
        if (digitos) {
          if (!/^\d+$/.test(t) || (t.length !== digitos && t.length !== digitos + 1)) {
            avisar(
              'erro',
              `${rotulo} precisa de ${digitos} ou ${digitos + 1} números. Recebeu "${t}". Não vai imprimir.`,
            )
            throw null
          }
          const dv = digitoEAN(t.slice(0, digitos))
          if (t.length > digitos && t[digitos] !== dv)
            avisar(
              'erro',
              `${rotulo}: o último dígito deveria ser ${dv}, não ${t[digitos]}. Confira o código no cadastro.`,
            )
          t = t.slice(0, digitos) + dv
        } else if (/^1[AB]$/i.test(p[3])) {
          const r = code128Manual(t, () => null)
          t = r.texto
          mostrar = r.visivel
          extra = { raw: true }
        } else if (tipo === 'interleaved2of5') {
          t = t.replace(/\D/g, '')
          if (/C$/i.test(p[3])) t += digitoEAN(t)
          if (t.length % 2) t = '0' + t
        } else if (tipo === 'code39') t = t.toUpperCase()
        else if (tipo === 'rationalizedCodabar' && !/^[A-D].*[A-D]$/i.test(t)) {
          mostrar = t
          t = `A${t}A`
        } else if (tipo === 'gs1-128' && t[0] !== '(') t = t.length >= 19 ? `(00)${t.slice(-18)}` : `(01)${t}`
        const b = linear({
          tipo,
          texto: t,
          fina,
          larga,
          altura,
          legenda: p[7]?.toUpperCase() === 'B',
          mostrar,
          extra,
          dv: /^2C$/i.test(p[3]),
        })
        if (fina <= 1 && dpi <= 203)
          avisar('info', `${rotulo} com barra de 1 ponto. É bem fino, teste no leitor.`)
        por(+p[0], +p[1], b.w, b.h, rotDe(p[2]), b.desenho, rotulo, t.startsWith('^') ? texto : t)
      } catch (e) {
        if (e)
          avisar(
            'erro',
            `${rotulo} inválido com "${t}": não vai imprimir. (${String((e as Error).message ?? e).replace(/^.*?:\s*/, '')})`,
          )
        por(+p[0], +p[1], 120, Math.max(20, altura), rotDe(p[2]), { t: 'erro' }, 'Código inválido', texto)
      }
      return
    }

    if (/^b-?\d/.test(s)) {
      const { nums: p, texto } = partes(l.slice(1)),
        opc = p.slice(3),
        v = (k: string, d: number) => +(opc.find(o => o[0] === k && /^\d+$/.test(o.slice(1)))?.slice(1) ?? d)
      if (texto === null) {
        avisar('erro', 'Falta o código entre aspas.')
        return
      }
      try {
        const [rotulo, d] =
          p[2] === 'Q'
            ? ([
                'QR Code',
                matriz('qrcode', texto, v('s', 3), v('s', 3), {
                  eclevel: opc.find(o => /^e[LMQH]$/i.test(o))?.[1].toUpperCase() ?? 'M',
                }),
              ] as const)
            : p[2] === 'D'
              ? (['DataMatrix', matriz('datamatrix', texto, v('h', 5), v('h', 5))] as const)
              : p[2] === 'A'
                ? (['Aztec', matriz('azteccode', texto, v('d', 3), v('d', 3))] as const)
                : p[2] === 'P'
                  ? ([
                      'PDF417',
                      matriz('pdf417', texto, v('x', 2), v('y', v('x', 2) * 4), { rowmult: 1 }),
                    ] as const)
                  : (['', null] as const)
        if (!d) {
          avisar('alerta', `Código 2D "${p[2]}" ainda não é desenhado aqui.`)
          return
        }
        por(+p[0], +p[1], d.w, d.h, 0, d.desenho, rotulo, texto)
      } catch (e) {
        avisar('erro', `Código 2D inválido com "${texto}": não vai imprimir.`)
      }
      return
    }

    if ((m = s.match(/^L([OEW])(-?\d+),(-?\d+),(\d+),(\d+)/))) {
      por(
        +m[2],
        +m[3],
        +m[4],
        +m[5],
        0,
        { t: 'caixa', esp: 1e4, raio: 0 },
        'Linha',
        '',
        m[1] === 'E' ? 'inverte' : m[1] === 'W' ? 'branco' : 'preto',
      )
      return
    }
    if ((m = s.match(/^X(-?\d+),(-?\d+),(\d+),(\d+),(\d+)/))) {
      const [x, y, e, x2, y2] = m.slice(1).map(Number)
      por(
        Math.min(x, x2),
        Math.min(y, y2),
        Math.abs(x2 - x),
        Math.abs(y2 - y),
        0,
        { t: 'caixa', esp: e, raio: 0 },
        'Caixa',
        '',
      )
      return
    }
    if (/^G[GW]/.test(s)) {
      avisar('alerta', 'Imagem do EPL (GG ou GW) fica na impressora ou é binária. Não aparece aqui.')
      return
    }
    if (/^LS/.test(s)) {
      avisar('alerta', 'Linha diagonal (LS) ainda não é desenhada aqui.')
      return
    }
    if (/^V\d\d/.test(s) || /^C\d/.test(s)) {
      avisar('alerta', 'Variável e contador da impressora (V e C) não são simulados.')
      return
    }
    if (!IGNORAR.test(s))
      avisar(
        'alerta',
        `Não entendi "${s.slice(0, 20)}". No EPL, letra maiúscula e minúscula fazem diferença.`,
      )
  }

  src.split('\n').forEach(linha)
  if (pendente) {
    avisos.push({
      nivel: 'info',
      texto: 'Falta o P1 no final, que manda imprimir. Confira se o sistema coloca sozinho.',
    })
    fechar(1)
  }
  return etiquetas
}
