import type { Etiqueta, Item } from './tipos'
import { cssFonte } from './fontes'

export interface Caixa {
  x: number
  y: number
  w: number
  h: number
}
export interface Impresso {
  mascara: Uint8Array
  w: number
  h: number
  caixas: Caixa[]
  tinta: (Caixa | null)[]
}

const M = 160

export function imprimir(et: Etiqueta, W: number, H: number, girar: boolean): Impresso {
  W = Math.max(1, Math.round(W))
  H = Math.max(1, Math.round(H))
  const masc = new Uint8Array(W * H)
  const dy = et.origem === 'baixo' ? H : 0
  const cv = document.createElement('canvas')
  const g = cv.getContext('2d', { willReadFrequently: true })!
  const caixas: Caixa[] = [],
    tinta: (Caixa | null)[] = []
  const gira = girar !== et.invertida
  const virar = (c: Caixa): Caixa => (gira ? { x: W - c.x - c.w, y: H - c.y - c.h, w: c.w, h: c.h } : c)

  for (const it of et.itens) {
    const deitado = it.rot % 180 !== 0
    const bw = deitado ? it.h : it.w,
      bh = deitado ? it.w : it.h
    const X = Math.round(it.x),
      Y = Math.round(it.y + dy)
    caixas.push(virar({ x: X, y: Y, w: bw, h: bh }))
    const s = it.desenho.t === 'barras' ? 12 * 4 : 24
    const x0 = Math.max(-M, X - s),
      y0 = Math.max(-M, Y - s)
    const x1 = Math.min(W + M, Math.ceil(X + bw) + s),
      y1 = Math.min(H + M, Math.ceil(Y + bh) + s)
    if (x1 <= x0 || y1 <= y0) {
      tinta.push(null)
      continue
    }
    cv.width = x1 - x0
    cv.height = y1 - y0
    g.fillStyle = g.strokeStyle = '#000'
    g.translate(X - x0, Y - y0)
    if (it.rot === 90) {
      g.translate(bw, 0)
      g.rotate(Math.PI / 2)
    }
    if (it.rot === 180) {
      g.translate(bw, bh)
      g.rotate(Math.PI)
    }
    if (it.rot === 270) {
      g.translate(0, bh)
      g.rotate(-Math.PI / 2)
    }
    desenhar(g, it)
    const a = g.getImageData(0, 0, cv.width, cv.height).data
    let mx0 = 1e9,
      my0 = 1e9,
      mx1 = -1e9,
      my1 = -1e9
    for (let y = 0, i = 3; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++, i += 4) {
        if (a[i] < 115) continue
        const lx = x + x0,
          ly = y + y0
        if (lx < mx0) mx0 = lx
        if (lx > mx1) mx1 = lx
        if (ly < my0) my0 = ly
        if (ly > my1) my1 = ly
        if (lx < 0 || ly < 0 || lx >= W || ly >= H) continue
        const k = ly * W + lx
        masc[k] = it.modo === 'branco' ? 0 : it.modo === 'inverte' ? 1 - masc[k] : 1
      }
    tinta.push(
      mx1 < mx0 || it.modo === 'branco'
        ? null
        : virar({ x: mx0, y: my0, w: mx1 - mx0 + 1, h: my1 - my0 + 1 }),
    )
  }
  if (gira) masc.reverse()
  return { mascara: masc, w: W, h: H, caixas, tinta }
}

function desenhar(g: CanvasRenderingContext2D, it: Item) {
  const d = it.desenho,
    { w, h } = it
  const escrever = (
    ls: { texto: string; x: number; base: number }[],
    f: NonNullable<Extract<typeof d, { t: 'texto' }>['fonte']>,
  ) => {
    g.font = cssFonte(f)
    g.textBaseline = 'alphabetic'
    for (const l of ls) {
      if (!f.passo) {
        g.save()
        g.translate(l.x, l.base)
        g.scale(f.escalaX, 1)
        g.fillText(l.texto, 0, 0)
        g.restore()
        continue
      }
      ;[...l.texto].forEach((c, i) => {
        const lc = g.measureText(c).width * f.escalaX
        g.save()
        g.translate(l.x + i * f.passo! + (f.passo! - lc) / 2, l.base)
        g.scale(f.escalaX, 1)
        g.fillText(c, 0, 0)
        g.restore()
      })
    }
  }
  switch (d.t) {
    case 'texto':
      escrever(d.linhas, d.fonte)
      break
    case 'barras':
      d.barras.forEach(([x, l], i) =>
        g.fillRect(x, 0, l, Math.round(d.altura) + (d.guardas?.includes(i) ? d.guarda! : 0)),
      )
      if (d.legenda && d.fonte) escrever(d.legenda, d.fonte)
      break
    case 'matriz':
      for (let y = 0; y < d.rows; y++)
        for (let x = 0; x < d.cols; x++) if (d.px[y * d.cols + x]) g.fillRect(x * d.mx, y * d.my, d.mx, d.my)
      break
    case 'caixa': {
      const ey = Math.min(d.esp, h / 2),
        ex = Math.min(d.espV ?? d.esp, w / 2)
      g.beginPath()
      g.roundRect(0, 0, w, h, d.raio)
      if (ex < w / 2 && ey < h / 2) g.roundRect(ex, ey, w - 2 * ex, h - 2 * ey, Math.max(0, d.raio - ex))
      g.fill('evenodd')
      break
    }
    case 'elipse': {
      g.beginPath()
      g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7)
      const rx = w / 2 - d.esp,
        ry = h / 2 - d.esp
      if (rx > 0 && ry > 0) {
        g.moveTo(w / 2 + rx, h / 2)
        g.ellipse(w / 2, h / 2, rx, ry, 0, 0, 7)
      }
      g.fill('evenodd')
      break
    }
    case 'diagonal': {
      const e = Math.min(d.esp, w)
      g.beginPath()
      if (d.sentido === 'R') {
        g.moveTo(0, h)
        g.lineTo(e, h)
        g.lineTo(w, 0)
        g.lineTo(w - e, 0)
      } else {
        g.moveTo(0, 0)
        g.lineTo(e, 0)
        g.lineTo(w, h)
        g.lineTo(w - e, h)
      }
      g.fill()
      break
    }
    case 'erro':
      g.lineWidth = 2
      g.strokeRect(1, 1, w - 2, h - 2)
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(w, h)
      g.moveTo(w, 0)
      g.lineTo(0, h)
      g.stroke()
  }
}

// calor > 0 engorda os traços; calor < 0 afina e clareia.
export function revelar(cv: HTMLCanvasElement, r: Impresso, escala: number, calor: number) {
  const { w, h } = r
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  const ga = a.getContext('2d')!,
    im = ga.createImageData(w, h)
  for (let i = 0; i < r.mascara.length; i++) im.data[i * 4 + 3] = r.mascara[i] ? 255 : 0
  ga.putImageData(im, 0, 0)
  const s = Math.max(1, Math.min(6, Math.ceil(escala), Math.floor(Math.sqrt(14e6 / (w * h)))))
  cv.width = w * s
  cv.height = h * s
  const g = cv.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingEnabled = s > 1
  g.drawImage(a, 0, 0, cv.width, cv.height)
  if (calor > 0.05) {
    const e = calor * 0.5 * s
    g.globalAlpha = 0.35 + calor * 0.4
    for (const [x, y] of [
      [e, 0],
      [-e, 0],
      [0, e],
      [0, -e],
    ])
      g.drawImage(a, x, y, cv.width, cv.height)
    g.globalAlpha = 1
  }
  const px = g.getImageData(0, 0, cv.width, cv.height),
    p = px.data
  const corte = s === 1 ? 0.4 : 0.5 - calor * 0.2
  const forca = calor < 0 ? 1 + calor * 0.5 : 1
  for (let i = 0, n = 0; i < p.length; i += 4, n++) {
    let v = (p[i + 3] / 255 - corte) / 0.22 + 0.5
    v = v < 0 ? 0 : v > 1 ? 1 : v
    if (calor < -0.2 && v) {
      const q = Math.sin(((n % cv.width) >> 1) * 12.9898 + (((n / cv.width) | 0) >> 1) * 78.233) * 43758.5453
      v *= q - Math.floor(q) < -calor * 0.45 ? 0.45 : 1
    }
    p[i] = 24
    p[i + 1] = 23
    p[i + 2] = 28
    p[i + 3] = v * forca * 255
  }
  g.putImageData(px, 0, 0)
}
