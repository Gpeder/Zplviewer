import { digitoEAN } from './barras'
import type { Linguagem } from './tipos'

const CONTROLE = /^(STX|SOH|CR|LF|ESC|ETX)$/i
const RE = /<([\p{L}_][\p{L}\p{N}_]*)>/gu

/** Acha os <campos> que o sistema troca pelos dados do produto. */
export function acharCampos(src: string) {
  return [...new Set([...src.matchAll(RE)].map(m => m[1]).filter(c => !CONTROLE.test(c)))]
}
export const trocarCampos = (src: string, v: Record<string, string>) =>
  src.replace(RE, (t, c) => CONTROLE.test(c) ? t : v[c] ?? t)

export function exemplo(campo: string, src: string, lg: Linguagem): string {
  const c = campo.toLowerCase(), i = src.indexOf(`<${campo}>`)
  if (/^tipo_?cod/.test(c)) return 'BE'
  if (/^pos/.test(c)) { // posição calculada pelo sistema: fica um pouco depois do último ^FO
    const ant = [...src.slice(0, i).matchAll(/\^F[OT](\d+)/g)].pop()
    return String((ant ? +ant[1] : 0) + 40)
  }
  if (/barra|ean|gtin/.test(c)) {
    const oito = lg === 'zpl' ? /\^B8/.test(src) && !/\^BE/.test(src) : /^[1-4][gG]/m.test(src) && !/^[1-4][fF]/m.test(src)
    const b = oito ? '7891234' : '789123456789'
    return b + digitoEAN(b)
  }
  if (/pre[cç]o|valor|atacado|consignado|varejo/.test(c)) return /atacado/.test(c) ? '229' : /consignado/.test(c) ? '416' : '49,90'
  if (/desc|nome|produto/.test(c)) return 'CAMISETA BASICA MANGA CURTA'
  if (/ref/.test(c)) return '5510BP'
  if (/tam/.test(c)) return 'M'
  if (/cor/.test(c)) return 'PRETO'
  if (/data|valid|fab/.test(c)) return '15/12/2026'
  if (/qt|quant/.test(c)) return '1'
  if (/lote/.test(c)) return 'L0123'
  if (/empresa|loja|marca/.test(c)) return 'LOJA EXEMPLO'
  if (/^(id|cod|num)/.test(c)) return '1234'
  return campo.toUpperCase()
}
