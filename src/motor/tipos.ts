// Medidas em pontos da impressora (203 dpi = 8 pontos por mm).
export type Rot = 0 | 90 | 180 | 270
export type Linguagem = 'zpl' | 'dpl' | 'epl'
export const LINGUAGENS: Linguagem[] = ['zpl', 'dpl', 'epl']
export type Familia = 'condensada' | 'mono' | 'sans'

export interface LinhaTexto {
  texto: string
  x: number
  base: number
}

export interface Codigo {
  tipo: string
  texto: string
  fina: number
  larga: number
  legenda: boolean
  acima: boolean
  dv: boolean
  ecc?: string
}

export type Desenho =
  | { t: 'texto'; linhas: LinhaTexto[]; fonte: Fonte }
  | {
      t: 'barras'
      codigo: Codigo
      barras: [number, number][]
      altura: number
      guarda?: number
      guardas?: number[]
      legenda?: LinhaTexto[]
      fonte?: Fonte
    }
  | {
      t: 'matriz'
      codigo?: Codigo
      px: ArrayLike<number>
      cols: number
      rows: number
      mx: number
      my: number
    }
  | { t: 'caixa'; esp: number; espV?: number; raio: number }
  | { t: 'elipse'; esp: number }
  | { t: 'diagonal'; esp: number; sentido: 'R' | 'L' }
  | { t: 'erro' }

export interface Fonte {
  familia: Familia
  tam: number
  peso: number
  escalaX: number
  passo?: number
}

export interface Item {
  x: number
  y: number
  w: number
  h: number
  rot: Rot
  desenho: Desenho
  modo: 'preto' | 'branco' | 'inverte'
  linha: number
  tipo: string
  conteudo: string
}

export interface Aviso {
  // [etiqueta, item] de cada coisa cortada.
  itens?: [number, number][]
  nivel: 'erro' | 'alerta' | 'info'
  texto: string
  linha?: number
  linhas?: number[]
}

export interface Etiqueta {
  itens: Item[]
  // No DPL o y conta da borda de baixo.
  origem: 'topo' | 'baixo'
  largura?: number
  altura?: number
  calor: number
  calorTexto?: string
  quantidade: number
  invertida: boolean
  avisos: Aviso[]
}

export function ancorar(px: number, py: number, w: number, h: number, rot: Rot, ax: number, ay: number) {
  if (rot === 90) return { x: px - (h - ay), y: py - ax }
  if (rot === 180) return { x: px - (w - ax), y: py - (h - ay) }
  if (rot === 270) return { x: px - ay, y: py - (w - ax) }
  return { x: px - ax, y: py - ay }
}
