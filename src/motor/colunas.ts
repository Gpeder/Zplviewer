import type { Linguagem } from './tipos'
import type { Papel } from './index'

interface Pedido {
  src: string; lg: Linguagem; dpi: number; papel: Papel; n: number
  /** valor atual de um <campo>, pra calcular a posição na coluna nova */
  valor: (campo: string) => string
}
export interface Resultado { texto: string; papel: Papel; valores: Record<string, string> }

/**
 * Deixa a etiqueta com n colunas mexendo no código:
 * coluna que falta é uma cópia da 1ª, andando pro lado; coluna que sobra sai.
 * Coluna que já tem conteúdo fica como está.
 */
export function mudarColunas({ src, lg, dpi, papel, n, valor }: Pedido): Resultado {
  const novo: Papel = { ...papel, colunas: n, vao: papel.colunas === 1 && n > 1 && !papel.vao ? 3 : papel.vao }
  const passoMM = novo.larg + novo.vao, valores: Record<string, string> = {}
  /** em que coluna cai um x (em mm) */
  const coluna = (mm: number) => Math.max(0, Math.floor((mm - novo.margem + Math.min(novo.vao, 2) / 2) / passoMM + 1e-6))
  const largTotal = novo.margem * 2 + n * novo.larg + (n - 1) * novo.vao
  const faltam = (tem: Set<number>) => tem.has(0) ? Array.from({ length: n }, (_, c) => c).filter(c => !tem.has(c)) : []

  if (lg === 'dpl') {
    const linhas = src.split('\n')
    const metrico = linhas.some(l => /^(<STX>|\x02)?m\s*$/.test(l)), porMM = metrico ? 10 : 100 / 25.4
    const registro = (l: string) => {
      const m = l.match(/^([1-4](?:W\w\w|[0-9A-Za-z]).{5}\d{4})(\d{4})(.*)$/)
      return m && { ini: m[1], col: +m[2], fim: m[3] }
    }
    const tem = new Set<number>()
    const ficam = linhas.filter(l => {
      const r = registro(l)
      if (!r) return true
      const c = coluna(r.col / porMM)
      if (c < n) tem.add(c)
      return c < n
    })
    const base = ficam.map(registro).filter(r => r && coluna(r.col / porMM) === 0)
    const extra = faltam(tem).flatMap(c => base.map(r => r!.ini + String(Math.round(r!.col + c * passoMM * porMM)).padStart(4, '0') + r!.fim))
    const ult = ficam.reduce((u, l, i) => registro(l) ? i : u, -1)
    ficam.splice(ult + 1, 0, ...extra)
    return { texto: ficam.join('\n'), papel: novo, valores }
  }

  const pt = (mm: number) => Math.round((mm / 25.4) * dpi), mm = (p: number) => (p / dpi) * 25.4
  // cada ^XA...^XZ é uma etiqueta
  const texto = src.split(/(?<=\^XZ)/i).map(bloco => {
    const lh = +(bloco.match(/\^LH(\d+)/i)?.[1] ?? 0), tem = new Set<number>()
    const base: { pre: string; cmd: string; x: string; resto: string }[] = []
    let atual = 0, fim = -1, pulo = 0
    const limpo = bloco.replace(/([^]*?)(\^F[OT])(<[^>]+>|\d*)([^]*?\^FS)/gi, (tudo, pre: string, cmd: string, x: string, resto: string, pos: number) => {
      const campo = x.match(/^<(.+)>$/)?.[1], num = campo ? parseFloat(valor(campo)) : +x || 0
      if (!isNaN(num)) atual = coluna(mm(num + lh))
      if (atual >= n) {
        // tira o campo, mas deixa o que vier antes dele (^XA, ^PW...)
        const sobra = pre.replace(/\s+$/, '')
        pulo += tudo.length - sobra.length
        return sobra
      }
      tem.add(atual)
      fim = pos + tudo.length - pulo
      // ^CF, ^BY e ^FW soltos valem pro campo seguinte, então vão junto na cópia
      if (atual === 0) base.push({ pre: (pre.match(/\^(CF|BY|FW)[^\^~]*/gi) ?? []).map(s => s.trim()).join(''), cmd, x, resto })
      return tudo
    })
    if (fim < 0) return bloco
    const extra = faltam(tem).map(c => {
      const anda = pt(c * passoMM)
      return base.map(b => {
        const campo = b.x.match(/^<(.+)>$/)?.[1]
        let x: string
        if (!campo) x = String((+b.x || 0) + anda)
        else if (/\d+$/.test(campo)) { // <posicao_x1> vira <posicao_x2>
          const outro = campo.replace(/\d+$/, d => String(+d + c))
          valores[outro] = String((parseFloat(valor(campo)) || 0) + anda)
          x = `<${outro}>`
        } else x = String((parseFloat(valor(campo)) || 0) + anda)
        return b.pre + b.cmd + x + b.resto
      }).join('\n')
    })
    const r = limpo.slice(0, fim) + extra.map(e => '\n\n' + e).join('') + limpo.slice(fim)
    return r.replace(/\^PW\d+/i, `^PW${pt(largTotal)}`)
  }).join('')
  return { texto, papel: novo, valores }
}
