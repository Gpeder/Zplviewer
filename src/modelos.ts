import type { Linguagem, Papel } from './motor'

/**
 * Modelos prontos. Tudo em mm, contando do canto de cima da etiqueta.
 * O mesmo desenho vira ZPL ou DPL. Pra criar um novo, copie um da lista e mude os números.
 */
type Item =
  /** letra: 1 = pequena, 2 = média, 3 = grande, 4 = bem grande */
  | { t: 'texto'; v: string; x: number; y: number; letra: 1 | 2 | 3 | 4; larg: number; lado?: 'L' | 'C' | 'R'; linhas?: number }
  /** mod = largura da barra fina em pontos */
  | { t: 'ean13' | 'code128'; x: number; y: number; alt: number; mod: 1 | 2 | 3; semNumero?: boolean }
  | { t: 'linha'; x: number; y: number; larg: number }

export interface Modelo {
  id: string; grupo: string; nome: string; papel: Papel; itens: Item[]
  valores: Record<string, string>
  /** código DPL já testado na impressora, no lugar do gerado */
  dpl?: string
}

const ANEL = { referencia: '5869', tamanho: '20', descricao: 'ANEL SOLITARIO AZ', preco: '149,90' }
const ROUPA = { descricao: 'CAMISETA BASICA', cor: 'PRETO', referencia: '5510BP', tamanho: 'M', preco: '49,90' }
const ENVIO = { destinatario: 'MARIA EXEMPLO', endereco: 'RUA DAS FLORES, 100 - CENTRO', cidade: 'RIBEIRAO PRETO - SP', cep: '14000-000', pedido: '12345', volume: '1/1', codbarras: 'PED12345' }

/** Rabicho: barras na 1ª metade, textos na 2ª. No meio fica a dobra. */
function rabicho(larg: number, alt: number, corpo: number, lado: 'rabichoD' | 'rabichoE' = 'rabichoD'): Pick<Modelo, 'papel' | 'itens' | 'valores'> {
  const k = alt / 11, x0 = lado === 'rabichoE' ? larg - corpo : 0, meio = x0 + corpo / 2
  return {
    papel: { larg, alt, colunas: 1, vao: 0, margem: 5, vaoV: 3, formato: lado, corpo },
    valores: ANEL,
    itens: [
      { t: 'ean13', x: x0 + 12.8, y: 0.6 * k, alt: 6 * k, mod: 1 },
      { t: 'texto', v: '<referencia>', x: meio + 2.6, y: 0.6 * k, letra: 2, larg: 15 },
      { t: 'texto', v: '<tamanho>', x: meio + 17.5, y: 0.6 * k, letra: 2, larg: 9 },
      { t: 'texto', v: '<descricao>', x: meio + 2.6, y: 4 * k, letra: 1, larg: 24.4 },
      { t: 'texto', v: 'R$ <preco>', x: meio + 2.6, y: 7.8 * k, letra: 1, larg: 24.4 },
    ],
  }
}

export const MODELOS: Modelo[] = [
  {
    id: 'anel-95x11', grupo: 'Joia e ótica (rabicho)', nome: 'Anel 95 × 11', ...rabicho(95, 11, 59),
    dpl: `<STX>L
D11
H12
PC
1f1102400180070<codbarras>
101200000050070<codbarras>
121100000320148<referencia>
121100000320210<tamanho>
111100000210148<descricao>
111100000060148R$ <preco>
E
`,
  },
  {
    // os dois lados saem iguais: dobra no meio e lê dos dois lados
    id: 'joia-95x15', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 95 × 15, rabicho fino',
    valores: { referencia: 'PU_3202', tamanho: 'U', preco: '99,90' },
    papel: { larg: 95, alt: 15, colunas: 1, vao: 0, margem: 2, vaoV: 3, formato: 'finoD', corpo: 61 },
    itens: [0, 30.9].flatMap((x): Item[] => [
      { t: 'texto', v: '<referencia>', x: x + 2.5, y: 1, letra: 2, larg: 15 },
      { t: 'texto', v: 'TAM:<tamanho>', x: x + 18.3, y: 1, letra: 2, larg: 11 },
      { t: 'ean13', x: x + 4.5, y: 4.9, alt: 5.1, mod: 2, semNumero: true },
      { t: 'texto', v: 'R$ <preco>', x: x + 2.5, y: 11.2, letra: 2, larg: 27, lado: 'C' },
    ]),
  },
  { id: 'joia-95x12', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 95 × 12', ...rabicho(95, 12, 60) },
  { id: 'joia-95x12-esq', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 95 × 12, rabicho à esquerda', ...rabicho(95, 12, 60, 'rabichoE') },
  { id: 'joia-92x10', grupo: 'Joia e ótica (rabicho)', nome: 'Joia 92 × 10', ...rabicho(92, 10, 58) },
  {
    id: 'roupa-4-colunas', grupo: 'Roupa', nome: 'Roupa 23,5 × 17, 4 colunas', valores: ROUPA,
    papel: { larg: 23.5, alt: 17, colunas: 4, vao: 1.5, margem: 1.5, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 0.5, y: 1.2, letra: 1, larg: 22.5, lado: 'C' },
      { t: 'ean13', x: 5.8, y: 4, alt: 3.8, mod: 1 },
      { t: 'texto', v: 'COR: <cor>', x: 0.5, y: 10.6, letra: 1, larg: 22.5, lado: 'C' },
      { t: 'texto', v: '<referencia>', x: 0.8, y: 13.6, letra: 1, larg: 10 },
      { t: 'texto', v: 'R$ <preco>', x: 10.7, y: 13.6, letra: 1, larg: 12, lado: 'R' },
    ],
  },
  {
    id: 'tag-40x60', grupo: 'Roupa', nome: 'Tag de roupa 40 × 60, 2 colunas', valores: ROUPA,
    papel: { larg: 40, alt: 60, colunas: 2, vao: 3, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 2, y: 12, letra: 1, larg: 36, lado: 'C' },
      { t: 'texto', v: 'REF: <referencia>', x: 2, y: 17, letra: 1, larg: 36, lado: 'C' },
      { t: 'texto', v: 'COR: <cor>', x: 2, y: 21, letra: 1, larg: 36, lado: 'C' },
      { t: 'texto', v: 'TAM: <tamanho>', x: 2, y: 26, letra: 2, larg: 36, lado: 'C' },
      { t: 'ean13', x: 8, y: 33, alt: 10, mod: 2 },
      { t: 'texto', v: 'R$ <preco>', x: 2, y: 50, letra: 3, larg: 36, lado: 'C' },
    ],
  },
  {
    id: 'produto-33x22', grupo: 'Produto', nome: 'Produto 33 × 22, 3 colunas', valores: ROUPA,
    papel: { larg: 33, alt: 22, colunas: 3, vao: 2, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 1, y: 1.5, letra: 1, larg: 31, lado: 'C' },
      { t: 'ean13', x: 5, y: 4.8, alt: 7.5, mod: 2 },
      { t: 'texto', v: '<referencia>', x: 1.5, y: 17, letra: 1, larg: 13 },
      { t: 'texto', v: 'R$ <preco>', x: 14, y: 16.5, letra: 2, larg: 17.5, lado: 'R' },
    ],
  },
  {
    id: 'produto-40x25', grupo: 'Produto', nome: 'Produto 40 × 25, 2 colunas', valores: ROUPA,
    papel: { larg: 40, alt: 25, colunas: 2, vao: 3, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 1.5, y: 2, letra: 1, larg: 37, lado: 'C' },
      { t: 'ean13', x: 8, y: 5.5, alt: 9, mod: 2 },
      { t: 'texto', v: '<referencia>', x: 2, y: 20, letra: 1, larg: 15 },
      { t: 'texto', v: 'R$ <preco>', x: 18, y: 19.5, letra: 2, larg: 20, lado: 'R' },
    ],
  },
  {
    id: 'produto-50x30', grupo: 'Produto', nome: 'Produto 50 × 30, 2 colunas', valores: ROUPA,
    papel: { larg: 50, alt: 30, colunas: 2, vao: 2, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 2, y: 2.5, letra: 2, larg: 46, lado: 'C' },
      { t: 'ean13', x: 13, y: 7, alt: 10, mod: 2 },
      { t: 'texto', v: 'REF: <referencia>', x: 2.5, y: 24, letra: 1, larg: 20 },
      { t: 'texto', v: 'R$ <preco>', x: 22, y: 22.5, letra: 3, larg: 25.5, lado: 'R' },
    ],
  },
  {
    id: 'caixa-100x50', grupo: 'Caixa e envio', nome: 'Caixa 100 × 50', valores: ROUPA,
    papel: { larg: 100, alt: 50, colunas: 1, vao: 0, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: '<descricao>', x: 4, y: 4, letra: 4, larg: 92 },
      { t: 'texto', v: 'REF: <referencia>', x: 4, y: 12, letra: 2, larg: 45 },
      { t: 'texto', v: 'TAM: <tamanho>  COR: <cor>', x: 4, y: 17, letra: 2, larg: 60 },
      { t: 'ean13', x: 8, y: 24, alt: 16, mod: 3 },
      { t: 'texto', v: 'R$ <preco>', x: 52, y: 33, letra: 4, larg: 44, lado: 'R' },
    ],
  },
  {
    id: 'envio-100x150', grupo: 'Caixa e envio', nome: 'Envio 100 × 150', valores: ENVIO,
    papel: { larg: 100, alt: 150, colunas: 1, vao: 0, margem: 1, vaoV: 3 },
    itens: [
      { t: 'texto', v: 'DESTINATARIO', x: 5, y: 8, letra: 2, larg: 90 },
      { t: 'texto', v: '<destinatario>', x: 5, y: 14, letra: 4, larg: 90 },
      { t: 'texto', v: '<endereco>', x: 5, y: 23, letra: 3, larg: 90 },
      { t: 'texto', v: '<cidade>', x: 5, y: 30, letra: 3, larg: 90 },
      { t: 'texto', v: 'CEP <cep>', x: 5, y: 38, letra: 4, larg: 90 },
      { t: 'linha', x: 5, y: 50, larg: 90 },
      { t: 'texto', v: 'PEDIDO <pedido>', x: 5, y: 55, letra: 4, larg: 90 },
      { t: 'texto', v: 'VOLUME <volume>', x: 5, y: 65, letra: 3, larg: 90 },
      { t: 'linha', x: 5, y: 76, larg: 90 },
      { t: 'code128', x: 14, y: 88, alt: 30, mod: 3 },
    ],
  },
]

const LETRA = { 1: { zpl: 17, dpl: 1, alt: 13, passo: 9 }, 2: { zpl: 24, dpl: 2, alt: 18, passo: 12 }, 3: { zpl: 38, dpl: 3, alt: 27, passo: 16 }, 4: { zpl: 56, dpl: 4, alt: 36, passo: 21 } }

export function gerar(m: Modelo, lg: Linguagem, dpi: number) {
  if (lg === 'dpl') return m.dpl ?? gerarDPL(m, dpi)
  const p = (mm: number) => Math.round((mm / 25.4) * dpi), esc = dpi / 203
  const colunas = Array.from({ length: m.papel.colunas }, (_, c) => {
    const x0 = m.papel.margem + c * (m.papel.larg + m.papel.vao)
    return m.itens.map(i => {
      const pos = `^FO${p(x0 + i.x)},${p(i.y)}`
      if (i.t === 'linha') return `${pos}^GB${p(i.larg)},2,2^FS`
      if (i.t === 'texto') { const h = Math.round(LETRA[i.letra].zpl * esc); return `${pos}^A0N,${h},${h}^FB${p(i.larg)},${i.linhas ?? 1},0,${i.lado ?? 'L'},0^FD${i.v}^FS` }
      return `${pos}^BY${Math.round(i.mod * esc)}^${i.t === 'ean13' ? 'BE' : 'BC'}N,${p(i.alt)},${i.semNumero ? 'N' : 'Y'},N^FD<codbarras>^FS`
    }).join('\n')
  })
  const { margem, larg, vao, colunas: n, alt } = m.papel
  return `^XA\n^CI28\n^PW${p(margem * 2 + n * larg + (n - 1) * vao)}\n^LL${p(alt)}\n\n${colunas.join('\n\n')}\n\n^XZ\n`
}

function gerarDPL(m: Modelo, dpi: number) {
  const pol = (mm: number, n = 4) => String(Math.max(0, Math.round((mm / 25.4) * 100))).padStart(n, '0')
  const ponto = 25.4 / 203, troca = (s: string) => s.replace(/<(\w+)>/g, (_, c) => m.valores[c] ?? c)
  const esc = Math.round(dpi / 203)
  const linhas = Array.from({ length: m.papel.colunas }, (_, c) => {
    const x0 = m.papel.margem + c * (m.papel.larg + m.papel.vao)
    return m.itens.flatMap(i => {
      const base = (y: number) => pol(m.papel.alt - y)
      if (i.t === 'linha') return [`1X11000${base(i.y)}${pol(x0 + i.x)}L${pol(i.larg, 3)}002`]
      if (i.t === 'texto') {
        // DPL não centraliza fonte fixa: calcula pela quantidade de letras do exemplo
        const l = LETRA[i.letra], sobra = i.larg - [...troca(i.v)].length * l.passo * ponto
        const x = x0 + i.x + (i.lado === 'R' ? sobra : i.lado === 'C' ? sobra / 2 : 0)
        return [`1${l.dpl}11000${base(i.y + l.alt * ponto)}${pol(x)}${i.v}`]
      }
      const mod = i.mod * esc, fim = i.y + i.alt
      return [
        `1${i.t === 'ean13' ? 'f' : 'e'}${mod}${mod}${pol(i.alt, 3)}${base(fim)}${pol(x0 + i.x)}<codbarras>`,
        ...i.semNumero ? [] : [`10${i.mod > 2 ? 3 : i.mod}${i.mod + 1}000${base(fim + 0.5 + 7 * (i.mod + 1) * ponto)}${pol(x0 + i.x)}<codbarras>`],
      ]
    }).join('\n')
  })
  return `<STX>L\nD11\nH10\n${linhas.join('\n')}\nE\n`
}
