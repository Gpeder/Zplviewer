import { unzlibSync } from 'fflate'
import { ancorar, type Aviso, type Desenho, type Etiqueta, type Fonte, type Item, type Rot } from './tipos'
import { medir } from './fontes'
import { code128Manual, digitoEAN, linear, matriz, type Simbolo } from './barras'

interface Cmd {
  c: string
  p: string
  linha: number
}
interface Grafico {
  px: Uint8Array
  cols: number
  rows: number
}

// Altura, largura, espaço e linha de base, em pontos.
const BITMAP: Record<string, [number, number, number, number]> = {
  A: [9, 5, 1, 7],
  B: [11, 7, 2, 11],
  C: [18, 10, 2, 14],
  D: [18, 10, 2, 14],
  E: [28, 15, 5, 23],
  F: [26, 13, 3, 21],
  G: [60, 40, 8, 48],
  H: [21, 13, 6, 21],
}
const ROT: Record<string, Rot> = { N: 0, R: 90, I: 180, B: 270 }
const IGNORAR = new Set([
  'MM',
  'MN',
  'MT',
  'MF',
  'PR',
  'JM',
  'JU',
  'JS',
  'JZ',
  'JA',
  'JB',
  'JC',
  'JD',
  'JE',
  'JF',
  'JG',
  'JI',
  'JL',
  'JN',
  'JO',
  'JP',
  'JQ',
  'JR',
  'JT',
  'JW',
  'JX',
  'TA',
  'PP',
  'PN',
  'PF',
  'PS',
  'MC',
  'MP',
  'MU',
  'MW',
  'ML',
  'ID',
  'IS',
  'KL',
  'KN',
  'KP',
  'SS',
  'ST',
  'SL',
  'SO',
  'SZ',
  'SX',
  'SC',
  'SE',
  'SQ',
  'SR',
  'SF',
  'HH',
  'HS',
  'HI',
  'HM',
  'HZ',
  'HV',
  'WD',
  'CN',
  'CM',
  'CV',
  'CW',
  'LF',
  'RS',
  'RF',
  'NC',
  'ND',
  'NI',
  'NR',
  'NS',
  'NT',
  'XS',
  'ZZ',
  'EG',
  'DB',
  'DE',
  'DS',
  'DT',
  'DU',
  'DY',
  'CO',
  'CP',
  'TO',
  'FM',
  'FP',
  'PA',
  'XB',
  'WC',
  'PH',
  'PW',
  'WT',
  'WV',
  'RV',
  'RR',
  'RB',
])

function separar(src: string): Cmd[] {
  const re = /[\^~](A@|A[0-9A-Za-z]|[A-Za-z][A-Za-z0-9@])([^\^~]*)/g
  const out: Cmd[] = []
  let m: RegExpExecArray | null,
    pos = 0,
    linha = 0
  while ((m = re.exec(src))) {
    for (; pos < m.index; pos++) if (src.charCodeAt(pos) === 10) linha++
    const c = m[1].toUpperCase()
    out.push({ c, p: m[2].replace(/[\r\n]/g, ''), linha })
  }
  return out
}

const num = (s: string | undefined, d: number) => {
  const n = parseFloat(s ?? '')
  return isNaN(n) ? d : n
}

export function lerZPL(src: string): Etiqueta[] {
  const cmds = separar(src)
  const etiquetas: Etiqueta[] = []
  const graficos: Record<string, Grafico> = {}
  const modelos: Record<string, Cmd[]> = {}
  const fixo = {
    larg: undefined as number | undefined,
    alt: undefined as number | undefined,
    lh: [0, 0],
    md: 0,
    sd: undefined as number | undefined,
    cf: { f: '0', h: 9, w: 0 } as { f: string; h: number; w: number },
    inv: false,
    ls: 0,
    lt: 0,
    utf8: false,
  }

  let bloco: Cmd[] = [],
    dentro = false,
    viuXA = false
  for (const k of cmds) {
    if (k.c === 'XA') {
      if (dentro && bloco.length) fechar(false)
      dentro = true
      viuXA = true
      bloco = []
      continue
    }
    if (k.c === 'XZ') {
      fechar(true)
      dentro = false
      bloco = []
      continue
    }
    if (k.c === 'DG') {
      baixarGrafico(k)
      continue
    }
    bloco.push(k)
  }
  if (bloco.some(k => k.c === 'FD' || k.c.startsWith('G'))) fechar(false)
  return etiquetas

  function baixarGrafico(k: Cmd) {
    const m = k.p.match(/^([^,]*),(\d+),(\d+),([\s\S]*)$/)
    if (m) graficos[nome(m[1])] = decodificar(m[4], +m[2], +m[3])
  }

  function fechar(temXZ: boolean) {
    const df = bloco.find(k => k.c === 'DF')
    if (df) {
      modelos[nome(df.p)] = bloco.filter(k => k !== df)
      return
    }
    const et = montar(bloco)
    if (!viuXA)
      et.avisos.push({ nivel: 'info', texto: 'Falta o ^XA no começo. Confira se o sistema coloca sozinho.' })
    if (!temXZ)
      et.avisos.push({ nivel: 'info', texto: 'Falta o ^XZ no final. Confira se o sistema coloca sozinho.' })
    if (et.itens.length || et.avisos.some(a => a.nivel !== 'info')) etiquetas.push(et)
  }

  function montar(lista: Cmd[]): Etiqueta {
    const itens: Item[] = [],
      avisos: Aviso[] = []
    const avisar = (nivel: Aviso['nivel'], texto: string, linha?: number) => {
      if (!avisos.some(a => a.texto === texto && a.linha === linha)) avisos.push({ nivel, texto, linha })
    }
    const cs = lista.flatMap(k => {
      if (k.c !== 'XF') return [k]
      const md = modelos[nome(k.p)]
      if (!md) {
        avisar('alerta', `O modelo ${k.p} está gravado na impressora, não no arquivo.`, k.linha)
        return []
      }
      return md
    })
    const valores: Record<string, string> = {}
    cs.forEach((k, i) => {
      if (k.c !== 'FN') return
      const fd = cs.slice(i + 1, i + 4).find(x => x.c === 'FD' || x.c === 'FS')
      if (fd?.c === 'FD') valores[parseInt(k.p)] = fd.p
    })

    let qtd = 1,
      fw: Rot = 0,
      fwJust = 0,
      lr = false
    const by = { m: 2, r: 3, h: 10 }
    const novo = () => ({
      x: 0,
      y: 0,
      ft: false,
      just: 0,
      fonte: null as null | { f: string; rot: Rot; h: number; w: number },
      bloco: null as null | { w: number; n: number; esp: number; j: string; rec: number },
      barra: null as null | Cmd,
      fr: false,
      fh: '',
      fd: null as string | null,
      linha: -1,
      fn: '',
      by: { ...by },
    })
    let f = novo()

    const por = (
      w: number,
      h: number,
      rot: Rot,
      d: Desenho,
      tipo: string,
      conteudo: string,
      linha: number,
      modo: Item['modo'] = 'preto',
      ay = h,
    ) => {
      const ox = fixo.lh[0] + f.x - fixo.ls,
        oy = fixo.lh[1] + f.y + fixo.lt
      let pos: { x: number; y: number }
      if (f.ft) pos = ancorar(ox, oy, w, h, rot, f.just === 1 ? w : 0, ay)
      else pos = { x: ox - (f.just === 1 ? (rot % 180 ? h : w) : 0), y: oy }
      itens.push({
        ...pos,
        w,
        h,
        rot,
        desenho: d,
        tipo,
        conteudo,
        linha,
        modo: modo === 'preto' && (f.fr || lr) ? 'inverte' : modo,
      })
    }

    const terminar = () => {
      if (f.fn && f.fd === null) f.fd = valores[parseInt(f.fn)] ?? null
      if (f.fd === null) {
        f = novo()
        return
      }
      let dado = f.fd
      if (f.fh) dado = hexa(dado, f.fh, fixo.utf8)
      else if (/[^\x00-\x7f]/.test(dado) && !fixo.utf8)
        avisar('alerta', 'Tem acento e falta o ^CI28. Na impressora a letra pode sair trocada.', f.linha)
      if (f.barra) barra(f.barra, dado)
      else texto(dado)
      f = novo()
    }

    const texto = (dado: string) => {
      const cfg = f.fonte ?? { f: fixo.cf.f, rot: fw, h: fixo.cf.h, w: fixo.cf.w }
      const { fonte, altura, base, maiuscula } = resolverFonte(cfg.f, cfg.h, cfg.w)
      if (maiuscula) dado = dado.toUpperCase()
      if (!f.bloco) {
        const w = medir(dado, fonte)
        if (dado.trim())
          por(
            w,
            altura,
            cfg.rot,
            { t: 'texto', fonte, linhas: [{ texto: dado, x: 0, base }] },
            'Texto',
            dado,
            f.linha,
            'preto',
            base,
          )
        return
      }
      const b = f.bloco
      let linhas = quebrar(dado, fonte, b.w, b.rec)
      if (linhas.length > b.n) {
        avisar(
          'alerta',
          `Texto não cabe em ${b.n} linha${b.n > 1 ? 's' : ''} do ^FB: as palavras que sobram saem por cima da última linha.`,
          f.linha,
        )
      }
      const passo = altura + b.esp
      const ls = linhas.map((l, i) => {
        const w = medir(l.texto, fonte),
          larg = b.w - (i ? b.rec : 0)
        const x = (i ? b.rec : 0) + (b.j === 'C' ? (larg - w) / 2 : b.j === 'R' ? larg - w : 0)
        return { texto: l.texto, x, base: base + Math.min(i, b.n - 1) * passo }
      })
      const h = b.n * passo - b.esp
      if (dado.trim())
        por(
          b.w,
          h,
          cfg.rot,
          { t: 'texto', fonte, linhas: ls },
          'Texto',
          dado.replace(/\\&/g, ' '),
          f.linha,
          'preto',
          base + (b.n - 1) * passo,
        )
    }

    const barra = (k: Cmd, dado: string) => {
      const p = k.p.split(','),
        rot = ROT[p[0]?.trim().toUpperCase()] ?? fw
      const m = Math.max(1, Math.round(f.by.m)),
        larga = Math.max(m + 1, Math.round(f.by.m * f.by.r))
      const sim = (s: string | undefined, d: boolean) => (s?.trim() ? s.trim().toUpperCase() === 'Y' : d)
      const lin = (
        tipo: string,
        t: string,
        ih: number,
        iv: number,
        ia: number,
        extra?: object,
        mostrar?: string,
        pv = true,
      ) =>
        linear({
          tipo,
          texto: t,
          fina: m,
          larga,
          altura: num(p[ih], f.by.h),
          legenda: sim(p[iv], pv),
          legendaAcima: sim(p[ia], false),
          extra,
          mostrar,
        })
      let s: Simbolo,
        rotulo = 'Código de barras'
      const digitos = (n: number, tam: string) => {
        const d = dado.replace(/\D/g, '')
        if (d !== dado.trim()) avisar('erro', `${tam} só aceita números. Recebeu "${dado}".`, f.linha)
        if (d.length < n)
          avisar(
            'alerta',
            `${tam} precisa de ${n} dígitos e recebeu ${d.length}. A impressora completa com zeros.`,
            f.linha,
          )
        if (d.length > n + 1)
          avisar(
            'erro',
            `${tam} aceita ${n + 1} dígitos e recebeu ${d.length}. Vai sair outro código.`,
            f.linha,
          )
        const b = d.slice(0, n).padStart(n, '0'),
          dv = digitoEAN(b)
        if (d.length === n + 1 && d[n] !== dv)
          avisar(
            'erro',
            `${tam}: o último dígito deveria ser ${dv}, não ${d[n]}. A impressora troca sozinha e o leitor lê outro número.`,
            f.linha,
          )
        return b + dv
      }
      try {
        switch (k.c) {
          case 'BE': {
            rotulo = 'EAN-13'
            const t = digitos(12, rotulo)
            s = lin('ean13', t, 1, 2, 3)
            break
          }
          case 'B8': {
            rotulo = 'EAN-8'
            const t = digitos(7, rotulo)
            s = lin('ean8', t, 1, 2, 3)
            break
          }
          case 'BU': {
            rotulo = 'UPC-A'
            const t = digitos(11, rotulo)
            s = lin('upca', t, 1, 2, 3)
            break
          }
          case 'B9': {
            rotulo = 'UPC-E'
            s = lin('upce', dado.replace(/\D/g, '').slice(0, 7), 1, 2, 3)
            break
          }
          case 'BC': {
            rotulo = 'Code 128'
            const modo = p[5]?.trim().toUpperCase()
            if (modo === 'A' && !/^>/.test(dado)) s = lin('code128', dado, 1, 2, 3)
            else if (modo === 'D') s = lin('gs1-128', dado.replace(/>8/g, ''), 1, 2, 3)
            else {
              const entrada =
                modo === 'U' ? '>;>8' + dado.replace(/\D/g, '').slice(0, 19).padStart(19, '0') : dado
              const t = code128Manual(
                modo === 'U' ? entrada + digitoEAN(entrada.slice(4)) : entrada,
                codigoZebra,
              )
              s = lin('code128', t.texto, 1, 2, 3, { raw: true }, t.visivel)
            }
            break
          }
          case 'B3':
            rotulo = 'Code 39'
            {
              const t = dado.toUpperCase().replace(/^\*|\*$/g, '')
              s = lin('code39', t, 2, 3, 4, { includecheck: sim(p[1], false) }, `*${t}*`)
            }
            break
          case 'BL':
            rotulo = 'Code 39 (LOGMARS)'
            s = lin('code39', dado.toUpperCase(), 1, 99, 2, { includecheck: true })
            break
          case 'BA':
            rotulo = 'Code 93'
            s = lin('code93', dado, 1, 2, 3, { includecheck: true })
            break
          case 'B2': {
            rotulo = 'Intercalado 2 de 5'
            let t = dado.replace(/\D/g, '')
            const cd = sim(p[4], false)
            if ((t.length + +cd) % 2) t = '0' + t
            s = lin('interleaved2of5', t, 1, 2, 3, { includecheck: cd }, cd ? t + digitoEAN(t) : t)
            break
          }
          case 'BI':
            rotulo = 'Industrial 2 de 5'
            s = lin('industrial2of5', dado, 1, 2, 3)
            break
          case 'BJ':
            rotulo = 'Standard 2 de 5'
            s = lin('iata2of5', dado, 1, 2, 3)
            break
          case 'BK':
            rotulo = 'Codabar'
            s = lin(
              'rationalizedCodabar',
              (p[5]?.trim() || 'A') + dado.replace(/^[A-D]|[A-D]$/gi, '') + (p[6]?.trim() || 'A'),
              2,
              3,
              4,
              {},
              dado,
            )
            break
          case 'B1':
            rotulo = 'Code 11'
            s = lin('code11', dado, 2, 3, 4)
            break
          case 'BM':
            rotulo = 'MSI'
            s = lin('msi', dado, 2, 3, 4)
            break
          case 'BP':
            rotulo = 'Plessey'
            s = lin('plessey', dado, 2, 3, 4)
            break
          case 'BQ': {
            rotulo = 'QR Code'
            const mg = num(p[2], 3)
            const q = dado.match(/^([HQML]?)([AM]),([NABK]\d{0,4})?([\s\S]*)$/i)
            let ecc = p[3]?.trim() || 'Q',
              t = dado
            if (q) {
              ecc = q[1] || ecc
              t = q[2].toUpperCase() === 'M' ? q[4] : (q[3] ?? '') + q[4]
            } else {
              t = dado.replace(/^.{0,3}?,/, '') || dado.slice(3)
              avisar(
                'alerta',
                'QR Code: o ^FD deve começar com "QA," (ou "LA,", "MA,"…). Sem isso a impressora come os primeiros caracteres.',
                f.linha,
              )
            }
            s = matriz('qrcode', t, mg, mg, { eclevel: ecc.toUpperCase() })
            break
          }
          case 'BX': {
            rotulo = 'DataMatrix'
            const mg = num(p[1], Math.max(1, Math.round(f.by.h / 18)))
            s = matriz('datamatrix', dado, mg, mg)
            break
          }
          case 'B7': {
            rotulo = 'PDF417'
            s = matriz('pdf417', dado, m, num(p[1], f.by.h), {
              columns: num(p[3], 0),
              rows: num(p[4], 0),
              eclevel: num(p[2], 0) || undefined,
              rowmult: 1,
            })
            s = compactar(s, num(p[1], f.by.h))
            break
          }
          case 'B0':
          case 'BO': {
            rotulo = 'Aztec'
            const mg = num(p[1], 3)
            s = matriz('azteccode', dado, mg, mg)
            break
          }
          case 'BR': {
            rotulo = 'GS1 DataBar'
            s = lin(
              'databaromni',
              '(01)' +
                dado
                  .replace(/\D/g, '')
                  .slice(0, 13)
                  .padStart(13, '0')
                  .replace(/^(\d{13})$/, x => x + digitoEAN(x)),
              4,
              99,
              99,
              {},
              undefined,
              false,
            )
            break
          }
          default:
            avisar('alerta', `Código de barras ^${k.c} ainda não é desenhado aqui.`, k.linha)
            return
        }
      } catch (e) {
        avisar(
          'erro',
          `${rotulo} inválido com "${dado}": a impressora não vai imprimir. (${limpo(e)})`,
          f.linha,
        )
        por(120, Math.max(20, f.by.h), rot, { t: 'erro' }, rotulo, dado, f.linha)
        return
      }
      if (s.desenho.t === 'barras' && m === 1 && !rotulo.includes('UPC-E'))
        avisar('info', `${rotulo} com barra de 1 ponto (^BY1). É bem fino, teste no leitor.`, k.linha)
      // Com ^FO, o QR Code desce a altura do ^BY.
      const desloca = k.c === 'BQ' && !f.ft ? f.by.h : 0
      f.y += desloca
      por(
        s.w,
        s.h,
        rot,
        s.desenho,
        rotulo,
        dado,
        f.linha,
        'preto',
        s.desenho.t === 'barras' ? s.desenho.altura : s.h,
      )
    }

    for (const k of cs) {
      const p = k.p.split(',')
      const c = k.c
      if (c[0] === 'A' && c !== 'A@') {
        const r = p[0].trim().toUpperCase()
        const h = num(p[1], 0),
          w = num(p[2], 0)
        f.fonte = { f: c[1], rot: ROT[r] ?? fw, h: h || (w ? 0 : fixo.cf.h), w: w || (h ? 0 : fixo.cf.w) }
        continue
      }
      if (c[0] === 'B' && c !== 'BY') {
        f.barra = k
        continue
      }
      switch (c) {
        case 'A@':
          f.fonte = {
            f: '0',
            rot: ROT[p[0].trim().toUpperCase()] ?? fw,
            h: num(p[1], fixo.cf.h),
            w: num(p[2], 0),
          }
          avisar('info', 'Fonte baixada na impressora (^A@): aqui aparece uma parecida.', k.linha)
          break
        case 'FO':
        case 'FT':
          f.x = num(p[0], 0)
          f.y = num(p[1], 0)
          f.just = num(p[2], fwJust)
          f.ft = c === 'FT'
          break
        case 'FB':
          f.bloco = {
            w: num(p[0], 0),
            n: Math.max(1, num(p[1], 1)),
            esp: num(p[2], 0),
            j: (p[3] || 'L').trim().toUpperCase(),
            rec: num(p[4], 0),
          }
          if (!f.bloco.w) f.bloco = null
          break
        case 'TB': {
          const alt = num(p[2], 1),
            hh = f.fonte?.h || fixo.cf.h || 9
          f.bloco = { w: num(p[1], 1), n: Math.max(1, Math.floor(alt / hh)), esp: 0, j: 'L', rec: 0 }
          break
        }
        case 'FD':
        case 'FV':
          f.fd = k.p
          f.linha = k.linha
          break
        case 'SN':
          f.fd = p[0]
          f.linha = k.linha
          break
        case 'FN':
          f.fn = k.p.match(/\d+/)?.[0] ?? ''
          if (f.linha < 0) f.linha = k.linha
          break
        case 'FS':
          terminar()
          break
        case 'FR':
          f.fr = true
          break
        case 'FH':
          f.fh = k.p.trim()[0] ?? '_'
          break
        case 'FW':
          fw = ROT[p[0].trim().toUpperCase()] ?? fw
          fwJust = num(p[1], fwJust)
          break
        case 'LR':
          lr = k.p.trim().toUpperCase() === 'Y'
          break
        case 'CF':
          fixo.cf = {
            f: p[0].trim().toUpperCase() || fixo.cf.f,
            h: num(p[1], num(p[2], 0) ? 0 : fixo.cf.h),
            w: num(p[2], 0),
          }
          break
        case 'BY':
          by.m = num(p[0], by.m)
          by.r = num(p[1], by.r)
          by.h = num(p[2], by.h)
          f.by = { ...by }
          break
        case 'LH':
          fixo.lh = [num(p[0], 0), num(p[1], 0)]
          break
        case 'LS':
          fixo.ls = num(p[0], 0)
          break
        case 'LT':
          fixo.lt = num(p[0], 0)
          break
        case 'LL':
          fixo.alt = num(p[0], 0) || undefined
          break
        case 'PW':
          fixo.larg = num(p[0], 0) || undefined
          break
        case 'PO':
          fixo.inv = k.p.trim().toUpperCase() === 'I'
          break
        case 'PQ':
          qtd = Math.max(1, num(p[0], 1))
          break
        case 'MD':
          fixo.md = num(p[0], 0)
          break
        case 'SD':
          fixo.sd = num(p[0], 15)
          break
        case 'CI':
          fixo.utf8 = ['28', '29', '30'].includes(k.p.trim())
          break
        case 'GB': {
          const t = Math.max(1, num(p[2], 1)),
            w = Math.max(t, num(p[0], t)),
            h = Math.max(t, num(p[1], t))
          const raio = (num(p[4], 0) / 8) * (Math.min(w, h) / 2)
          por(
            w,
            h,
            0,
            { t: 'caixa', esp: t, raio },
            w <= t || h <= t ? 'Linha' : 'Caixa',
            '',
            k.linha,
            p[3]?.trim().toUpperCase() === 'W' ? 'branco' : 'preto',
          )
          break
        }
        case 'GC': {
          const d = Math.max(3, num(p[0], 3))
          por(
            d,
            d,
            0,
            { t: 'elipse', esp: num(p[1], 1) },
            'Círculo',
            '',
            k.linha,
            p[2]?.trim().toUpperCase() === 'W' ? 'branco' : 'preto',
          )
          break
        }
        case 'GE':
          por(
            num(p[0], 3),
            num(p[1], 3),
            0,
            { t: 'elipse', esp: num(p[2], 1) },
            'Elipse',
            '',
            k.linha,
            p[3]?.trim().toUpperCase() === 'W' ? 'branco' : 'preto',
          )
          break
        case 'GD': {
          const t = num(p[2], 1)
          por(
            Math.max(t, num(p[0], t)),
            Math.max(t, num(p[1], t)),
            0,
            { t: 'diagonal', esp: t, sentido: /^[L\\]/i.test(p[4]?.trim() ?? '') ? 'L' : 'R' },
            'Diagonal',
            '',
            k.linha,
            p[3]?.trim().toUpperCase() === 'W' ? 'branco' : 'preto',
          )
          break
        }
        case 'GS': {
          const r = p[0].trim().toUpperCase()
          f.fonte = { f: '0', rot: ROT[r] ?? fw, h: num(p[1], fixo.cf.h), w: num(p[2], 0) }
          ;(f as any).gs = true
          break
        }
        case 'GF': {
          const m = k.p.match(/^\s*([ABC])?\s*,\s*(\d*)\s*,\s*(\d+)\s*,\s*(\d+)\s*,([\s\S]*)$/i)
          if (!m || /[BC]/i.test(m[1] ?? 'A')) {
            avisar('alerta', 'Imagem binária (^GFB) não dá pra ler de um .txt.', k.linha)
            break
          }
          try {
            const g = decodificar(m[5], +m[3], +m[4])
            por(g.cols, g.rows, 0, { t: 'matriz', ...g, mx: 1, my: 1 }, 'Imagem', '', k.linha)
          } catch {
            avisar('erro', 'Imagem ^GF corrompida.', k.linha)
          }
          break
        }
        case 'XG':
        case 'IM': {
          const g = graficos[nome(p[0])]
          if (!g) {
            avisar('alerta', `A imagem ${p[0]} está gravada na impressora, não no arquivo.`, k.linha)
            break
          }
          const mx = c === 'XG' ? num(p[1], 1) : 1,
            my = c === 'XG' ? num(p[2], 1) : 1
          por(g.cols * mx, g.rows * my, 0, { t: 'matriz', ...g, mx, my }, 'Imagem', p[0], k.linha)
          break
        }
        case 'FX':
        case 'PM':
        case 'CC':
        case 'CD':
        case 'CT':
          break
        default:
          if (!IGNORAR.has(c)) avisar('alerta', `Não conheço o comando ^${c}. Ele foi ignorado.`, k.linha)
      }
      if (c === 'FD' && (f as any).gs) {
        f.fd = ({ A: '®', B: '©', C: '™' } as any)[k.p.trim()] ?? k.p
        fixo.utf8 ||= false
      }
    }
    if (f.fd !== null) {
      avisar('alerta', 'Campo sem ^FS no final.', f.linha)
      terminar()
    }

    const nivel = fixo.sd !== undefined ? fixo.sd - 15 + fixo.md : fixo.md
    return {
      itens,
      origem: 'topo',
      largura: fixo.larg,
      altura: fixo.alt,
      avisos,
      quantidade: qtd,
      invertida: fixo.inv,
      calor: Math.max(-1, Math.min(1, nivel / 25)),
      calorTexto: fixo.sd !== undefined ? `~SD${fixo.sd}` : fixo.md ? `^MD${fixo.md}` : undefined,
    }
  }
}

function codigoZebra(s: string, i: number): [number, number] | null {
  if (s[i] !== '>') return null
  const v = (
    { '2': 96, '3': 97, '4': 98, '5': 99, '6': 100, '7': 101, '8': 102, '9': 103, ':': 104, ';': 105 } as any
  )[s[i + 1]]
  return v ? [v, 2] : null
}

const limpo = (e: unknown) => String((e as Error)?.message ?? e).replace(/^.*?bwipp?\.\w+#?\w*:\s*/i, '')
const nome = (s: string) =>
  s
    .trim()
    .toUpperCase()
    .replace(/^[A-Z]:/, '')
    .replace(/\.\w+$/, '')

export function resolverFonte(
  id: string,
  h: number,
  w: number,
): { fonte: Fonte; altura: number; base: number; maiuscula: boolean } {
  const b = BITMAP[id]
  if (b) {
    const [bh, bw, gap, base] = b
    const my = Math.max(1, Math.min(10, h ? Math.round(h / bh) : w ? Math.round(w / bw) : 1))
    const mx = Math.max(1, Math.min(10, w ? Math.round(w / bw) : my))
    const passo = (bw + gap) * mx
    const cap = (id === 'B' || id === 'H' ? bh : base) * my
    const tam = cap / 0.73
    return {
      altura: bh * my,
      base: base * my,
      maiuscula: id === 'B' || id === 'H',
      fonte: { familia: 'mono', tam, peso: id === 'B' ? 700 : 500, escalaX: (bw * mx) / (tam * 0.53), passo },
    }
  }
  const alt = h || w || 15
  return {
    altura: alt,
    base: alt * 0.75,
    maiuscula: false,
    fonte: { familia: 'condensada', tam: alt * ESC_TAM, peso: 700, escalaX: ((w || alt) / alt) * ESC_LARG },
  }
}
export const ESC_TAM = 1,
  ESC_LARG = 0.99

function quebrar(t: string, fonte: Fonte, larg: number, rec: number) {
  const out: { texto: string }[] = []
  for (const par of t.split('\\&')) {
    let atual = ''
    const lim = () => larg - (out.length ? rec : 0) + 0.5
    for (let pal of par.split(' ')) {
      const tenta = atual ? atual + ' ' + pal : pal
      if (medir(tenta, fonte) <= lim()) {
        atual = tenta
        continue
      }
      if (atual) {
        out.push({ texto: atual })
        atual = ''
      }
      while (medir(pal, fonte) > lim() && pal.length > 1) {
        let n = pal.length
        while (n > 1 && medir(pal.slice(0, n), fonte) > lim()) n--
        out.push({ texto: pal.slice(0, n) })
        pal = pal.slice(n)
      }
      atual = pal
    }
    out.push({ texto: atual })
  }
  while (out.length > 1 && !out[out.length - 1].texto) out.pop()
  return out
}

function hexa(s: string, marca: string, utf8: boolean) {
  const bytes: number[] = []
  for (let i = 0; i < s.length; i++) {
    const h = s.slice(i + 1, i + 3)
    if (s[i] === marca && /^[0-9a-f]{2}$/i.test(h)) {
      bytes.push(parseInt(h, 16))
      i += 2
    } else bytes.push(...new TextEncoder().encode(s[i]))
  }
  return new TextDecoder(utf8 ? 'utf-8' : 'windows-1252').decode(new Uint8Array(bytes))
}

function decodificar(dado: string, total: number, porLinha: number): Grafico {
  dado = dado.trim()
  const rows = Math.ceil(total / porLinha),
    bytes = new Uint8Array(rows * porLinha)
  const z = dado.match(/^:(Z64|B64):([^:]*)/)
  if (z) {
    const bin = Uint8Array.from(atob(z[2]), c => c.charCodeAt(0))
    bytes.set((z[1] === 'Z64' ? unzlibSync(bin) : bin).slice(0, bytes.length))
  } else {
    // Compressão ASCII: G-Y = 1-19, g-z = 20-400.
    const tam = porLinha * 2
    let linha = '',
      ant = '0'.repeat(tam),
      r = 0,
      n = 0
    const grava = (l: string) => {
      if (r < rows)
        for (let i = 0; i < porLinha; i++) bytes[r * porLinha + i] = parseInt(l.substr(i * 2, 2), 16) || 0
      ant = l
      r++
      linha = ''
    }
    for (const ch of dado) {
      if (/\s/.test(ch)) continue
      if (ch === ',') {
        grava(linha.padEnd(tam, '0'))
        n = 0
        continue
      }
      if (ch === '!') {
        grava(linha.padEnd(tam, 'F'))
        n = 0
        continue
      }
      if (ch === ':') {
        grava(ant)
        n = 0
        continue
      }
      if (ch >= 'G' && ch <= 'Y') {
        n += ch.charCodeAt(0) - 70
        continue
      }
      if (ch >= 'g' && ch <= 'z') {
        n += (ch.charCodeAt(0) - 102) * 20
        continue
      }
      linha += ch.repeat(n || 1)
      n = 0
      while (linha.length >= tam) {
        const resto = linha.slice(tam)
        grava(linha.slice(0, tam))
        linha = resto
      }
    }
    if (linha) grava(linha.padEnd(tam, '0'))
  }
  const cols = porLinha * 8,
    px = new Uint8Array(cols * rows)
  for (let i = 0; i < bytes.length; i++)
    for (let b = 0; b < 8; b++) if (bytes[i] & (128 >> b)) px[i * 8 + b] = 1
  return { px, cols, rows }
}

export function compactar(s: Simbolo, alt: number): Simbolo {
  const d = s.desenho
  if (d.t !== 'matriz') return s
  const linhas: number[][] = []
  for (let y = 0; y < d.rows; y++) {
    const l = Array.prototype.slice.call(d.px, y * d.cols, (y + 1) * d.cols) as number[]
    linhas.push(l)
  }
  return { ...s, h: linhas.length * alt, desenho: { ...d, px: linhas.flat(), rows: linhas.length, my: alt } }
}
