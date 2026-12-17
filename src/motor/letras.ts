export interface Letra {
  cod: string
  alt: number
  passo: number
}

export function combinar(
  f: { cod: string; w: number; h: number; gap: number }[],
  junta: (cod: string, mx: number, my: number) => string,
  ponto: number,
  max = 3,
) {
  const out: Letra[] = []
  for (const q of f)
    for (let mx = 1; mx <= max; mx++)
      for (let my = 1; my <= max; my++) {
        const r = (q.w * mx) / (q.h * my)
        if (r >= 0.36 && r <= 0.75)
          out.push({ cod: junta(q.cod, mx, my), alt: q.h * my * ponto, passo: (q.w + q.gap) * mx * ponto })
      }
  return out
}
