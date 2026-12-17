import type { Familia, Fonte } from './tipos'

const CSS: Record<Familia, string> = {
  condensada: '"Roboto Condensed"',
  mono: '"Roboto Mono"',
  sans: 'Arimo',
}
let ctx: CanvasRenderingContext2D | null = null

export const cssFonte = (f: Fonte) => `${f.peso} ${f.tam}px ${CSS[f.familia]}, sans-serif`

export async function carregarFontes() {
  await Promise.all(
    [
      '700 40px "Roboto Condensed"',
      '500 40px "Roboto Mono"',
      '700 40px "Roboto Mono"',
      '400 40px Arimo',
      '700 40px Arimo',
    ].map(f => document.fonts.load(f, 'Aç1')),
  )
}

export function medir(texto: string, f: Fonte) {
  if (f.passo) return [...texto].length * f.passo
  ctx ??= document.createElement('canvas').getContext('2d')!
  ctx.font = cssFonte(f)
  return ctx.measureText(texto).width * f.escalaX
}
