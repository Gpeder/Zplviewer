import { ancorar, type Aviso, type Desenho, type Etiqueta, type Fonte, type Item, type Rot } from './tipos'
import { medir } from './fontes'
import { code128Manual, digitoEAN, linear, matriz, type Simbolo } from './barras'

// Manual, Apêndice C: altura, largura, espaço.
const FONTES: [number, number, number][] = [
  [7, 5, 1],
  [13, 7, 2],
  [18, 10, 2],
  [27, 14, 2],
  [36, 18, 3],
  [52, 18, 3],
  [64, 32, 4],
  [32, 15, 5],
  [28, 15, 5],
]
const PT9: Record<string, number> = {
  '000': 5,
  '001': 6,
  '002': 8,
  '003': 10,
  '004': 12,
  '005': 14,
  '006': 18,
  '007': 24,
  '008': 30,
  '009': 36,
  '010': 48,
}
// Manual, Apêndice F: tipo, nome, altura (pol), barra fina e larga (pontos).
const BARRAS: Record<string, [string, string, number, number, number]> = {
  A: ['code39', 'Code 39', 0.4, 2, 6],
  B: ['upca', 'UPC-A', 0.8, 3, 3],
  C: ['upce', 'UPC-E', 0.8, 3, 3],
  D: ['interleaved2of5', 'Intercalado 2 de 5', 0.4, 2, 5],
  E: ['code128', 'Code 128', 0.4, 2, 2],
  F: ['ean13', 'EAN-13', 0.8, 3, 3],
  G: ['ean8', 'EAN-8', 0.8, 3, 3],
  H: ['code39', 'HIBC', 0.4, 2, 6],
  I: ['rationalizedCodabar', 'Codabar', 0.4, 3, 6],
  J: ['interleaved2of5', 'Intercalado 2 de 5 (com dígito)', 0.4, 2, 5],
  K: ['plessey', 'Plessey', 0.4, 2, 5],
  L: ['interleaved2of5', 'Intercalado 2 de 5 (com moldura)', 1.3, 2, 5],
  O: ['code93', 'Code 93', 0.4, 3, 6],
  Q: ['gs1-128', 'GS1-128', 1.4, 2, 2],
  W1J: ['code128', 'Code 128', 0.4, 2, 2],
  W1I: ['gs1-128', 'GS1-128', 0.4, 2, 2],
  W1N: ['industrial2of5', 'Industrial 2 de 5', 0.4, 2, 6],
  W1G: ['code11', 'Code 11', 0.5, 2, 5],
  W1S: ['iata2of5', 'Standard 2 de 5', 0.4, 2, 6],
}

const mult = (c: string) =>
  c >= '0' && c <= '9'
    ? +c
    : c >= 'A' && c <= 'Z'
      ? c.charCodeAt(0) - 55
      : c >= 'a' && c <= 'z'
        ? c.charCodeAt(0) - 61
        : 0

export function lerDPL(src: string, dpi: number): Etiqueta[] {
  const etiquetas: Etiqueta[] = []
  const linhas = src
    .replace(/<STX>|\^B(?=[A-Za-z])/gi, '\x02')
    .replace(/<SOH>/gi, '\x01')
    .replace(/<CR>/gi, '')
    .replace(/<LF>/gi, '')
    .replace(/\r\n/g, '\n')
    .split(/\n|\r/)
  let metrico = false,
    dentro = false
  let largura: number | undefined, altura: number | undefined
  let et = nova()
  let d = { w: dpi <= 203 ? 2 : 1, h: dpi <= 203 ? 2 : 1 },
    dy = 0,
    dx = 0,
    atr = 2,
    just = 'L',
    metLocal = metrico,
    espelho = false

  function nova(): Etiqueta {
    return { itens: [], origem: 'baixo', calor: 0, quantidade: 1, invertida: false, avisos: [] }
  }
  function comecar() {
    et = nova()
    d = { w: dpi <= 203 ? 2 : 1, h: dpi <= 203 ? 2 : 1 }
    dy = dx = 0
    atr = 2
    just = 'L'
    metLocal = metrico
    dentro = true
  }
  function fechar() {
    if (et.itens.length || et.avisos.some(a => a.nivel !== 'info')) {
      et.largura = largura
      et.altura = altura
      etiquetas.push(et)
    }
    dentro = false
  }
  const un = (v: number, m = metLocal) => (m ? (v / 254) * dpi : (v / 100) * dpi)

  const temL = linhas.some(l => /^\x02?L\s*$/.test(l))
  if (!temL) comecar()

  linhas.forEach((bruta, n) => {
    const avisar = (nivel: Aviso['nivel'], texto: string) => et.avisos.push({ nivel, texto, linha: n })
    if (bruta[0] === '\x01') return
    if (bruta[0] === '\x02' || !dentro) {
      const c = bruta.replace(/^\x02/, '').trim()
      if (/^L$/.test(c)) {
        if (dentro && temL && et.itens.length) fechar()
        comecar()
        return
      }
      if (c === 'm') metrico = metLocal = true
      else if (c === 'n') metrico = metLocal = false
      else if (/^KcPW\d{4}/i.test(c)) largura = un(+c.slice(4, 8), metrico)
      else if (/^c\d{4}/.test(c) && +c.slice(1, 5)) altura = un(+c.slice(1, 5), metrico)
      else if (/^I[A-Z]/.test(c)) avisarImagem()
      return
    }
    if (!bruta.trim()) return
    if (/^[1-4][0-9A-Za-z]/.test(bruta) && bruta.length >= 15) {
      registro(bruta, n)
      return
    }
    const r = bruta.trim(),
      v = r.slice(1)
    switch (r[0]) {
      case 'D':
        d = { w: +v[0] || 1, h: +v[1] || 1 }
        break
      case 'H': {
        const h = parseInt(v)
        if (!isNaN(h)) {
          et.calor = Math.max(-1, Math.min(1, (h - 10) / (h > 10 ? 16 : 10)))
          et.calorTexto = r
          if (h > 30) avisar('erro', `${r}: o calor do DPL vai só até H30.`)
        }
        break
      }
      case 'C':
        dx = un(+v || 0)
        break
      case 'R':
        dy = un(+v || 0)
        break
      case 'A':
        atr = +v || 2
        break
      case 'J':
        just = v[0] ?? 'L'
        break
      case 'Q':
        et.quantidade = Math.max(1, parseInt(v) || 1)
        break
      case 'm':
        metLocal = true
        break
      case 'n':
        metLocal = false
        break
      case 'M':
        espelho = !espelho
        if (espelho) avisar('alerta', 'M liga o modo espelho: a etiqueta sai invertida como num espelho.')
        break
      case 'E':
      case 'X':
        if (r[0] === 'E' && +v) et.quantidade = +v
        if (r[0] === 'X') avisar('alerta', 'X encerra sem imprimir. Para imprimir, use E.')
        fechar()
        break
      case 's':
        fechar()
        break
      case 'P':
      case 'p':
      case 'S':
      case 'T':
      case 'z':
      case '^':
      case '@':
      case '+':
      case '-':
      case '>':
      case '<':
      case '(':
      case ')':
      case ':':
      case 'c':
      case 'e':
      case 'f':
      case 'F':
      case 'B':
      case 'G':
      case 'y':
      case 'U':
      case 't':
      case '\x02':
        break
      case 'r':
        avisar('alerta', `${r} usa um modelo gravado na impressora, não no arquivo.`)
        break
      default:
        if (/^[1-4]/.test(r))
          avisar(
            'erro',
            `Linha curta: faltam números. O DPL precisa de 15 caracteres antes do texto e aqui tem ${r.length}.`,
          )
        else avisar('alerta', `Não entendi "${r.slice(0, 20)}". A impressora também deve ignorar.`)
    }
    function avisarImagem() {
      et.avisos.push({
        nivel: 'info',
        texto: 'O arquivo manda uma imagem pra impressora. Imagem DPL não é desenhada aqui.',
        linha: n,
      })
    }
  })
  if (dentro && et.itens.length) {
    et.avisos.push({ nivel: 'info', texto: 'Falta o E no final. Confira se o sistema coloca sozinho.' })
    fechar()
  }
  return etiquetas

  function registro(l: string, n: number) {
    const avisar = (nivel: Aviso['nivel'], texto: string) => et.avisos.push({ nivel, texto, linha: n })
    const rot = ((+l[0] - 1) * 90) as Rot
    let id = l[1],
      p = 2
    if (id === 'W') {
      id = l.slice(1, 4)
      p = 4
    }
    const c = l[p],
      dd = l[p + 1],
      eee = l.slice(p + 2, p + 5),
      fila = l.slice(p + 5, p + 9),
      col = l.slice(p + 9, p + 13)
    let dado = l.slice(p + 13)
    if (!/^\d{4}$/.test(fila) || !/^\d{4}$/.test(col)) {
      avisar(
        'erro',
        `Linha e coluna devem ser 4 números cada. Achei "${fila}" e "${col}". Conte os caracteres.`,
      )
      return
    }
    const px = un(+col) + dx,
      py = -(un(+fila) + dy)
    const modo: Item['modo'] = atr === 1 ? 'inverte' : 'preto'
    const por = (w: number, h: number, desenho: Desenho, tipo: string, conteudo = dado, ay = h) => {
      const ax = just === 'R' ? w : just === 'C' ? w / 2 : 0
      et.itens.push({
        ...ancorar(px, py, w, h, rot, ax, ay),
        w,
        h,
        rot,
        desenho,
        modo,
        linha: n,
        tipo,
        conteudo,
      })
    }

    if (id === 'X') {
      const t = dado[0],
        v = dado.slice(1)
      const q = (tam: number) => (v.match(new RegExp(`\\d{${tam}}`, 'g')) ?? []).map(x => un(+x))
      if (t === 'L' || t === 'l') {
        const [w, h] = q(t === 'L' ? 3 : 4)
        if (w && h) return por(w, h, { t: 'caixa', esp: 1e4, raio: 0 }, 'Linha', '')
      }
      if (t === 'B' || t === 'b') {
        const [w, h, a, b] = q(t === 'B' ? 3 : 4)
        if (w && h)
          return por(w, h, { t: 'caixa', esp: Math.max(1, a), espV: Math.max(1, b), raio: 0 }, 'Caixa', '')
      }
      if (t === 'C') {
        const raio = un(+v.slice(7, 11))
        if (raio) {
          et.itens.push({
            x: px - raio,
            y: py - raio,
            w: raio * 2,
            h: raio * 2,
            rot: 0,
            desenho: { t: 'elipse', esp: eee === '000' ? 1 : 1e4 },
            modo,
            linha: n,
            tipo: 'Círculo',
            conteudo: '',
          })
          return
        }
      }
      avisar('alerta', `Forma "${dado}" não é desenhada aqui.`)
      return
    }
    if (id === 'Y') {
      avisar('alerta', `A imagem "${dado}" está gravada na impressora, não no arquivo.`)
      return
    }

    if (/^[0-9]$/.test(id)) {
      const mw = Math.max(1, mult(c)) * d.w,
        mh = Math.max(1, mult(dd)) * d.h
      let fonte: Fonte, alt: number, base: number
      if (id !== '9') {
        const k = dpi / 203,
          [fh, fw, gap] = FONTES[+id]
        alt = fh * mh * k
        base = alt
        const cap = alt
        fonte = {
          familia: 'mono',
          tam: cap / 0.73,
          peso: 500,
          escalaX: (fw * mw * k) / ((cap / 0.73) * 0.53),
          passo: (fw + gap) * mw * k,
        }
        if (id === '0') dado = dado.toUpperCase()
      } else {
        let pt = PT9[eee] ?? 0,
          esc = 1,
          escalavel = false
        if (/^[A-Z]\d\d$/.test(eee) && !/^[SU]/.test(eee)) pt = +eee.slice(1)
        if (/^[SUu]/.test(eee)) {
          escalavel = true
          const le = (s: string) => (s[0] === 'P' ? (+s.slice(1) / 72) * dpi : +s)
          const m = dado.match(/^(P\d{3}|\d{4})(P\d{3}|\d{4})([\s\S]*)$/)
          if (!m) {
            avisar('erro', `A fonte ${eee} precisa da altura e da largura depois da coluna (ex.: P012P012).`)
            return
          }
          const hh = le(m[1]),
            ww = le(m[2])
          dado = m[3]
          pt = (hh * 72) / dpi
          esc = ww / hh
        }
        if (!pt) {
          pt = 10
          avisar('alerta', `Fonte 9 com código ${eee} é baixada na impressora. Aqui aparece uma parecida.`)
        }
        const tam = (pt / 72) * dpi * mh
        alt = tam
        base = tam * 0.8
        fonte =
          eee === 'S00'
            ? { familia: 'condensada', tam, peso: 700, escalaX: (esc * mw) / mh }
            : { familia: 'sans', tam, peso: escalavel ? 400 : 700, escalaX: (esc * mw) / mh }
      }
      if (!dado.trim()) return
      por(medir(dado, fonte), alt, { t: 'texto', fonte, linhas: [{ texto: dado, x: 0, base }] }, 'Texto')
      return
    }

    const cw = mult(c),
      ch = mult(dd)
    try {
      const D2: Record<string, [string, string]> = {
        W1c: ['datamatrix', 'DataMatrix'],
        W1C: ['datamatrix', 'DataMatrix'],
        W1d: ['qrcode', 'QR Code'],
        W1D: ['qrcode', 'QR Code'],
        W1f: ['azteccode', 'Aztec'],
        W1F: ['azteccode', 'Aztec'],
        z: ['pdf417', 'PDF417'],
        Z: ['pdf417', 'PDF417'],
      }
      if (D2[id]) {
        const [t, rotulo] = D2[id]
        let v = dado,
          extra: object = {}
        if (id === 'W1C' || id === 'W1F' || id === 'Z') v = v.slice(4)
        if (t === 'datamatrix') v = v.replace(/^(000|050|080|100|140|200)\d\d{3}\d{3}/, '')
        if (t === 'qrcode') {
          extra = { eclevel: 'M' }
          const m = id === 'W1D' && v.match(/^[12]?([HQML])?[0-8]?[AaM]?,/)
          if (m) {
            v = v.slice(m[0].length)
            extra = { eclevel: m[1] || 'M' }
          }
        }
        if (t === 'pdf417') {
          const m = v.match(/^[FT]\d(\d\d)(\d\d)/)
          if (m) {
            v = v.slice(m[0].length)
            extra = { columns: +m[1], rows: +m[2] }
          }
          extra = { ...extra, rowmult: 1 }
        }
        const mx = (cw || (t === 'pdf417' ? 2 : 4)) * (cw ? d.w : 1),
          my = (ch || (t === 'pdf417' ? 6 : 4)) * (ch ? d.h : 1)
        const s = matriz(t, v, mx, my, extra)
        return por(s.w, s.h, s.desenho, rotulo, v)
      }

      const def = BARRAS[id.length > 1 ? id.slice(0, 2) + id[2].toUpperCase() : id.toUpperCase()]
      if (!def) {
        avisar('alerta', `Código de barras "${id}" ainda não é desenhado aqui.`)
        return
      }
      const [tipo, rotulo, altPadrao, finaP, largaP] = def
      const legenda = id[id.length - 1] === id[id.length - 1].toUpperCase()
      const fina = ch ? ch * d.w : finaP,
        larga = Math.max(
          cw ? cw * d.w : largaP,
          fina + (['code39', 'interleaved2of5'].includes(tipo) ? 1 : 0),
        )
      if (tipo === 'code39' && cw && cw <= ch)
        avisar(
          'alerta',
          `${rotulo}: a barra larga (${cw}) precisa ser 2 ou 3 vezes a fina (${ch}). Assim o leitor não lê.`,
        )
      const altura = eee === '000' ? altPadrao * dpi : un(+eee)
      let t = dado.trim(),
        mostrar: string | undefined,
        extra: object = {}
      const ean: Record<string, number> = { ean13: 12, ean8: 7, upca: 11 }
      if (ean[tipo]) {
        const k = ean[tipo]
        if (!/^\d+$/.test(t)) {
          avisar('erro', `${rotulo} só aceita números. Recebeu "${t}". Não vai imprimir.`)
          throw null
        }
        if (t.length !== k && t.length !== k + 1) {
          avisar(
            'erro',
            `${rotulo} precisa de ${k} ou ${k + 1} dígitos e recebeu ${t.length}. Não vai imprimir.`,
          )
          throw null
        }
        const dv = digitoEAN(t.slice(0, k))
        if (t.length === k + 1 && t[k] !== dv) {
          avisar(
            'erro',
            `${rotulo}: o último dígito deveria ser ${dv}, não ${t[k]}. A Datamax imprime um código zerado quando isso acontece.`,
          )
          t = '0'.repeat(k + 1)
          mostrar = '0'.repeat(k) + dv
        } else t = t.slice(0, k) + dv
      } else if (tipo === 'code128' && id.toUpperCase() === 'E') {
        const r = code128Manual(t, (s, i) => {
          const x = s.charCodeAt(i + 1)
          return s[i] === '&' && x >= 64 && x <= 73 ? [x + 32, 2] : null
        })
        t = r.texto
        mostrar = r.visivel
        extra = { raw: true }
      } else if (tipo === 'interleaved2of5') {
        t = t.replace(/\D/g, '')
        if (id.toUpperCase() === 'J') t += digitoEAN(t)
        if (t.length % 2) t = '0' + t
      } else if (tipo === 'code39') {
        t = t.toUpperCase()
        mostrar = t
      } else if (tipo === 'code93') extra = { includecheck: true }
      else if (tipo === 'gs1-128' && t[0] !== '(')
        t = t.length === 19 || t.length === 20 ? `(00)${t.slice(-18)}` : `(01)${t}`
      const s: Simbolo = linear({
        tipo,
        texto: t,
        fina,
        larga,
        altura,
        legenda,
        mostrar,
        extra,
        dv: id.toUpperCase() === 'J',
      })
      if (fina <= 1 && dpi <= 203)
        avisar('info', `${rotulo} com barra de 1 ponto. É bem fino, teste no leitor.`)
      por(s.w, s.h, s.desenho, rotulo)
    } catch (e) {
      if (e)
        avisar(
          'erro',
          `${id} inválido com "${dado}": não vai imprimir. (${String((e as Error).message ?? e).replace(/^.*?:\s*/, '')})`,
        )
      por(120, 30, { t: 'erro' }, 'Código inválido')
    }
  }
}
