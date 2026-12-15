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
  if (/^tipo_?cod/.test(c)) return lg === 'epl' ? 'E30' : 'BE'
  if (/^pos/.test(c)) { // posição calculada pelo sistema: fica um pouco depois do último campo
    const ant = [...src.slice(0, i).matchAll(lg === 'epl' ? /^[AB](\d+)/gm : /\^F[OT](\d+)/g)].pop()
    return String((ant ? +ant[1] : 0) + 40)
  }
  // só dado de mentira aqui: nada de produto ou cliente de verdade
  if (/barra|ean|gtin/.test(c)) {
    const oito = lg === 'zpl' ? /\^B8/.test(src) && !/\^BE/.test(src) : lg === 'epl' ? /,E80,/.test(src) && !/,E30,/.test(src) : /^[1-4][gG]/m.test(src) && !/^[1-4][fF]/m.test(src)
    const b = oito ? '1234567' : '123456789012'
    return b + digitoEAN(b)
  }
  if (/pre[cç]o|valor|atacado|consignado|varejo/.test(c)) return '0,00'
  if (/desc|nome|produto/.test(c)) return 'NOME PRODUTO'
  if (/ref/.test(c)) return '0000'
  if (/tam/.test(c)) return 'U'
  if (/cor/.test(c)) return 'UNICA'
  if (/data|valid|fab/.test(c)) return '00/00/0000'
  if (/qt|quant/.test(c)) return '1'
  if (/lote/.test(c)) return 'L0000'
  if (/empresa|loja|marca/.test(c)) return 'NOME LOJA'
  if (/^(id|cod|num)/.test(c)) return '0000'
  return campo.toUpperCase()
}
