/** Tudo aqui é medido em PONTOS da impressora (203 dpi = 8 pontos por mm). */
export type Rot = 0 | 90 | 180 | 270
export type Linguagem = 'zpl' | 'dpl' | 'epl'
export const LINGUAGENS: Linguagem[] = ['zpl', 'dpl', 'epl']
export type Familia = 'condensada' | 'mono' | 'sans'

export interface LinhaTexto { texto: string; x: number; base: number }

export type Desenho =
  | { t: 'texto'; linhas: LinhaTexto[]; fonte: Fonte }
  | { t: 'barras'; barras: [number, number][]; altura: number; guarda?: number; guardas?: number[]; legenda?: LinhaTexto[]; fonte?: Fonte }
  | { t: 'matriz'; px: ArrayLike<number>; cols: number; rows: number; mx: number; my: number }
  | { t: 'caixa'; esp: number; espV?: number; raio: number }
  | { t: 'elipse'; esp: number }
  | { t: 'diagonal'; esp: number; sentido: 'R' | 'L' }
  | { t: 'erro' }

export interface Fonte {
  familia: Familia
  /** tamanho da fonte em pontos da impressora */
  tam: number
  peso: number
  /** escala horizontal aplicada ao desenho */
  escalaX: number
  /** se definido, cada letra ocupa essa largura fixa (fontes bitmap) */
  passo?: number
}

export interface Item {
  x: number; y: number          // canto superior esquerdo já rotacionado
  w: number; h: number          // tamanho antes de rotacionar
  rot: Rot
  desenho: Desenho
  modo: 'preto' | 'branco' | 'inverte'
  linha: number                 // linha do arquivo que gerou o item
  tipo: string
  conteudo: string
}

export interface Aviso { nivel: 'erro' | 'alerta' | 'info'; texto: string; linha?: number; linhas?: number[] }

export interface Etiqueta {
  itens: Item[]
  /** 'baixo' = DPL: y conta a partir da borda de baixo (valores negativos sobem) */
  origem: 'topo' | 'baixo'
  largura?: number
  altura?: number
  /** -1 = fraco, 0 = normal, 1 = muito quente */
  calor: number
  calorTexto?: string
  quantidade: number
  invertida: boolean
  avisos: Aviso[]
}

/** Coloca o ponto local (ax, ay) do campo em cima do ponto (px, py) da etiqueta. */
export function ancorar(px: number, py: number, w: number, h: number, rot: Rot, ax: number, ay: number) {
  if (rot === 90) return { x: px - (h - ay), y: py - ax }
  if (rot === 180) return { x: px - (w - ax), y: py - (h - ay) }
  if (rot === 270) return { x: px - ay, y: py - (w - ax) }
  return { x: px - ax, y: py - ay }
}
