import type { Etiqueta, Item, Linguagem } from './tipos'
import { lerZPL } from './zpl'
import { lerDPL } from './dpl'
import { lerEPL } from './epl'

export const ler = (src: string, lg: Linguagem, dpi: number) =>
  lg === 'zpl' ? lerZPL(src) : lg === 'epl' ? lerEPL(src, dpi) : lerDPL(src, dpi)

export interface Ponto {
  x: number
  y: number
}

/** Leva um ponto de dentro do item pra posição dele na etiqueta, contando do topo. */
export function naEtiqueta(it: Item, et: Etiqueta, alturaPapel: number, p: Ponto): Ponto {
  const y0 = it.y + (et.origem === 'baixo' ? alturaPapel : 0)
  if (it.rot === 90) return { x: it.x + it.h - p.y, y: y0 + p.x }
  if (it.rot === 180) return { x: it.x + it.w - p.x, y: y0 + it.h - p.y }
  if (it.rot === 270) return { x: it.x + p.y, y: y0 + it.w - p.x }
  return { x: it.x + p.x, y: y0 + p.y }
}
