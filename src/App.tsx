import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  acharCampos,
  adivinharPapel,
  conferir,
  corrigir,
  passar,
  corpoDe,
  temRabicho,
  detectar,
  exemplo,
  imprimir,
  ler,
  LINGUAGENS,
  mudarColunas,
  revelar,
  trocarCampos,
  type Aviso,
  type Linguagem,
  type Papel,
} from './motor'
import { gerar, type Modelo } from './modelos'
import { Modelos } from './ui/Modelos'
import { Editor } from './ui/Editor'
import { Converter } from './ui/Converter'
import { Escolha } from './ui/Escolha'
import { Baixar, Girar, Voltar } from './ui/Icones'
import { Colunas, Grupo, Num, Papeis } from './ui/Campos'
import { Rolo, type Folha } from './ui/Rolo'
import { guardar, lembrar, lerArquivo, salvarImagem } from './util'

interface Arquivo {
  id: string
  nome: string
  texto: string
  papel: Papel | null
  lg: Linguagem | null
  notas?: string[]
}
const criar = (nome: string, texto: string): Arquivo => ({
  id: Math.random().toString(36).slice(2),
  nome,
  texto,
  papel: null,
  lg: null,
})
const MAX = 40
const REAL = 96 / 25.4

export function App() {
  const [arquivos, setArquivos] = useState<Arquivo[]>(() => {
    const a = lembrar<Arquivo[]>('arquivos', [])
    return a.length ? a : [criar('etiqueta-1.txt', '')]
  })
  const [ativo, setAtivo] = useState(() => lembrar('ativo', ''))
  const [valores, setValores] = useState<Record<string, string>>(() => lembrar('valores', {}))
  const [dpi, setDpi] = useState(() => lembrar('dpi', 203))
  const [girar, setGirar] = useState(false)
  const [calorMao, setCalorMao] = useState<number | null>(null)
  const [zoom, setZoom] = useState<number | null>(null)
  const [linha, setLinha] = useState<number | null>(null)
  const [solta, setSolta] = useState(false)
  const [galeria, setGaleria] = useState(false)
  const [convertendo, setConvertendo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [arrastando, setArrastando] = useState(false)
  const [aviso, setAviso] = useState(false)
  const arrasto = useRef<{ src: string; antes: Arquivo } | null>(null)
  const [antes, setAntes] = useState<Arquivo | null>(null)
  const [salvos, setSalvos] = useState<{ nome: string; papel: Papel }[]>(() => lembrar('papeis', []))

  const arq = arquivos.find(a => a.id === ativo) ?? arquivos[0]
  const lg = arq.lg ?? detectar(arq.texto)
  const mudar = (m: Partial<Arquivo>) =>
    setArquivos(as => as.map(a => (a.id === arq.id ? { ...a, ...m } : a)))

  useEffect(() => guardar('arquivos', arquivos), [arquivos])
  useEffect(() => guardar('ativo', arq.id), [arq.id])
  useEffect(() => guardar('valores', valores), [valores])
  useEffect(() => guardar('dpi', dpi), [dpi])
  useEffect(() => guardar('papeis', salvos), [salvos])
  useEffect(() => {
    setCalorMao(null)
    setLinha(null)
    setAntes(null)
    setConvertendo(false)
  }, [arq.id])
  useEffect(() => setMotivo(''), [valores, dpi, arq.papel, arq.id])

  const campos = useMemo(() => acharCampos(arq.texto), [arq.texto])
  const chave = (c: string) => arq.nome + '/' + c
  const valor = (c: string) => valores[chave(c)] ?? exemplo(c, arq.texto, lg)
  const pronto = useMemo(
    () => trocarCampos(arq.texto, Object.fromEntries(campos.map(c => [c, valor(c)]))),
    [arq.texto, arq.nome, campos, valores, lg],
  )
  const { ets, falha } = useMemo(() => {
    try {
      return { ets: ler(pronto, lg, dpi), falha: '' }
    } catch (e) {
      return { ets: [], falha: String((e as Error).message) }
    }
  }, [pronto, lg, dpi])
  const auto = useMemo(() => adivinharPapel(ets, dpi), [ets, dpi])
  const papel = arq.papel ?? auto
  const largTotal = papel.margem * 2 + papel.colunas * papel.larg + (papel.colunas - 1) * papel.vao
  const { folhas, avisos } = useMemo(() => {
    const juntos = new Map<string, Aviso>()
    const folhas: Folha[] = ets.slice(0, MAX).map((et, e) => {
      const imp = imprimir(et, (largTotal / 25.4) * dpi, (papel.alt / 25.4) * dpi, girar),
        r = conferir(et, imp, papel, dpi)
      for (const a of [...r.avisos, ...et.avisos]) {
        const j = juntos.get(a.texto) ?? { ...a, linhas: [], itens: [] }
        juntos.set(a.texto, j)
        for (const [, i] of a.itens ?? []) j.itens!.push([e, i])
        if (a.linha !== undefined && !j.linhas!.includes(a.linha)) j.linhas!.push(a.linha)
      }
      return { et, imp, cortados: r.cortados }
    })
    const avisos = [...juntos.values()]
    const peso = { erro: 0, alerta: 1, info: 2 }
    return { folhas, avisos: avisos.sort((a, b) => peso[a.nivel] - peso[b.nivel]) }
  }, [ets, papel, dpi, girar])
  const calor = calorMao ?? ets[0]?.calor ?? 0

  const palco = useRef<HTMLDivElement>(null)
  const [tam, setTam] = useState({ w: 800, h: 500 })
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setTam({ w: e.contentRect.width, h: e.contentRect.height }))
    if (palco.current) ro.observe(palco.current)
    return () => ro.disconnect()
  }, [])
  const cabe = Math.max(
    1,
    Math.min((tam.w - 44) / (largTotal + 4), (tam.h - 44) / (papel.alt + papel.vaoV * 2), 24),
  )
  const pxmm = zoom ?? cabe

  const receber = useCallback(async (lista: Iterable<File>) => {
    const fs = [...lista].sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true }))
    const novos: Arquivo[] = []
    for (const f of fs) {
      const t = await lerArquivo(f),
        ant = novos[novos.length - 1]
      if (
        ant &&
        detectar(t) === 'zpl' &&
        !/\^XA/i.test(t) &&
        /\^XA/i.test(ant.texto) &&
        !/\^XZ/i.test(ant.texto)
      )
        ant.texto += '\n' + t
      else novos.push(criar(f.name, t))
    }
    if (!novos.length) return
    setArquivos(as => [...as, ...novos])
    setAtivo(novos[0].id)
  }, [])
  useEffect(() => {
    let n = 0
    const tem = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const entra = (e: DragEvent) => {
      if (tem(e)) {
        n++
        setSolta(true)
      }
    }
    const sai = (e: DragEvent) => {
      if (tem(e) && --n <= 0) setSolta(false)
    }
    const por = (e: DragEvent) => {
      if (tem(e)) e.preventDefault()
    }
    const cai = (e: DragEvent) => {
      if (tem(e)) {
        e.preventDefault()
        n = 0
        setSolta(false)
        receber(e.dataTransfer!.files)
      }
    }
    addEventListener('dragenter', entra)
    addEventListener('dragleave', sai)
    addEventListener('dragover', por)
    addEventListener('drop', cai)
    return () => {
      removeEventListener('dragenter', entra)
      removeEventListener('dragleave', sai)
      removeEventListener('dragover', por)
      removeEventListener('drop', cai)
    }
  }, [receber])
  const abrir = (a: Arquivo) => {
    setArquivos(as => [...as, a])
    setAtivo(a.id)
  }
  const nomeLivre = (base: string, l: Linguagem) => {
    const nomes = new Set(arquivos.map(a => a.nome))
    let nome = `${base}-${l}.txt`
    for (let n = 2; nomes.has(nome); n++) nome = `${base}-${l}-${n}.txt`
    return nome
  }
  const porColunas = (n: number) => {
    if (n === papel.colunas) return
    const r = mudarColunas({ src: arq.texto, lg, dpi, papel, n, valor })
    setAntes(arq)
    setLinha(null)
    setValores(v => ({
      ...v,
      ...Object.fromEntries(Object.entries(r.valores).map(([c, x]) => [chave(c), x])),
    }))
    mudar({ texto: r.texto, papel: r.papel })
  }
  const consertar = (lista: Aviso[]) => {
    // O mesmo texto repetido nas outras colunas é corrigido junto.
    const nome = ([e, i]: [number, number]) => ets[e].itens[i].tipo + ets[e].itens[i].conteudo
    const nomes = new Set(lista.flatMap(a => a.itens ?? []).map(nome))
    const alvos = avisos.flatMap(a => a.itens ?? []).filter(x => nomes.has(nome(x)))
    const r = corrigir({ src: arq.texto, lg, dpi, papel, girar, valor, alvos })
    if (r.texto !== arq.texto) {
      setAntes(arq)
      mudar({ texto: r.texto })
    }
    setMotivo(r.motivo)
  }
  const arrastar = (e: number, i: number, dx: number, dy: number, fim: boolean) => {
    // Sempre parte do código de quando começou a arrastar, pra não somar erro de arredondamento.
    arrasto.current ??= { src: arq.texto, antes: arq }
    const r = corrigir({
      src: arrasto.current.src,
      lg,
      dpi,
      papel,
      girar,
      valor,
      alvos: [[e, i]],
      arrasto: { dx, dy },
    })
    if (r.texto !== arq.texto) mudar({ texto: r.texto })
    setMotivo(r.motivo)
    if (fim) {
      if (r.texto !== arrasto.current.src) setAntes(arrasto.current.antes)
      arrasto.current = null
    }
  }
  const converterPara = (l: Linguagem) => {
    setConvertendo(false)
    const r = passar({ src: arq.texto, de: lg, para: l, dpi, papel, valor })
    const nome = nomeLivre(arq.nome.replace(/\.\w+$/, '').replace(/-(zpl|dpl|epl)(-\d+)?$/i, ''), l)
    setValores(v => ({ ...v, ...Object.fromEntries(campos.map(c => [nome + '/' + c, valor(c)])) }))
    abrir({ ...criar(nome, r.texto), lg: l, papel: { ...papel }, notas: r.notas })
  }
  const abrirModelo = (m: Modelo, l: Linguagem) => {
    const nome = nomeLivre(m.id, l)
    const a = { ...criar(nome, gerar(m, l, dpi)), lg: l, papel: { ...m.papel } }
    setValores(v => ({
      ...v,
      ...Object.fromEntries(Object.entries(m.valores).map(([c, x]) => [nome + '/' + c, x])),
    }))
    setArquivos(as => [...as.filter(x => x.texto.trim()), a])
    setAtivo(a.id)
    setGaleria(false)
  }
  const fechar = (id: string) => {
    const resto = arquivos.filter(a => a.id !== id),
      l = resto.length ? resto : [criar('etiqueta-1.txt', '')]
    setArquivos(l)
    if (id === arq.id) setAtivo(l[0].id)
  }

  const exportar = async () => {
    const s = 3,
      vao = Math.round((papel.vaoV / 25.4) * dpi) * s,
      W = folhas[0].imp.w * s,
      H = folhas[0].imp.h * s
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = folhas.length * (H + vao) - vao
    const g = cv.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, cv.width, cv.height)
    folhas.forEach((f, i) => {
      const t = document.createElement('canvas')
      revelar(t, f.imp, s, calor)
      g.drawImage(t, 0, i * (H + vao), W, H)
    })
    try {
      await salvarImagem(cv, arq.nome.replace(/\.\w+$/, '') + '.png')
    } catch {}
  }

  const sel =
    linha === null
      ? []
      : folhas
          .flatMap(f => f.et.itens.map((it, i) => ({ it, c: f.imp.caixas[i], h: f.imp.h })))
          .filter(s => s.it.linha === linha)
  const mm = (p: number) => ((p / dpi) * 25.4).toFixed(1).replace('.', ',')
  const copias = ets.reduce((s, e) => s + e.quantidade, 0)
  const cortes = avisos.filter(a => a.itens?.length)
  const graves = avisos.filter(a => a.nivel !== 'info').length

  return (
    <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
      <section className="flex flex-col gap-4 p-4 lg:h-full lg:w-[430px] lg:shrink-0 lg:overflow-y-auto">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-[20px] leading-tight font-semibold">Visualizador de etiquetas</h1>
          <div className="flex gap-2 max-lg:hidden [&_.botao]:px-2.5!">
            <Converter
              de={lg}
              pode={ets.length > 0}
              aberto={convertendo}
              aoAbrir={setConvertendo}
              aoEscolher={converterPara}
            />
            <button className="botao" onClick={() => setGaleria(true)}>
              Modelos
            </button>
            <Abrir aoReceber={receber} />
          </div>
        </header>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Arquivos abertos">
          {arquivos.map(a => (
            <span
              key={a.id}
              className={
                'inline-flex max-w-full items-center rounded border text-[15px] ' +
                (a.id === arq.id ? 'border-marca bg-campo font-semibold' : 'border-linha text-suave')
              }
            >
              <button
                className="h-9 truncate pl-3"
                aria-pressed={a.id === arq.id}
                onClick={() => setAtivo(a.id)}
              >
                {a.nome}
              </button>
              <button
                className="h-9 px-3 text-suave hover:text-corte"
                aria-label={`Fechar ${a.nome}`}
                onClick={() => fechar(a.id)}
              >
                ×
              </button>
            </span>
          ))}
          <button
            className="h-9 px-1 text-[15px] font-medium text-marca"
            onClick={() => abrir(criar(`etiqueta-${arquivos.length + 1}.txt`, ''))}
          >
            + Colar código
          </button>
        </div>

        <div className="h-[280px] shrink-0 lg:h-auto lg:min-h-[240px] lg:flex-1">
          <Editor
            key={arq.id}
            texto={arq.texto}
            aoMudar={t => {
              setAntes(null)
              setMotivo('')
              mudar({ texto: t })
            }}
            linha={linha}
            avisos={avisos}
            aoClicar={setLinha}
          />
        </div>

        {campos.length > 0 && (
          <div>
            <h2 className="mb-2 font-semibold">
              Campos do sistema <span className="font-normal text-suave">(dados de exemplo)</span>
            </h2>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 md:max-lg:grid-cols-3">
              {campos.map(c => (
                <label key={c} className="text-[14px] text-suave">
                  {c}
                  <input
                    id={'campo-' + c}
                    className="entrada mt-0.5"
                    value={valor(c)}
                    onChange={e => setValores({ ...valores, [chave(c)]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      <main className="mesa flex min-w-0 flex-1 flex-col max-lg:order-first lg:h-full">
        <div className="barra flex flex-wrap items-center gap-2 p-4 pb-0">
          <div className="flex gap-2 lg:hidden">
            <button className="botao" onClick={() => setGaleria(true)}>
              Modelos
            </button>
            <Converter
              de={lg}
              pode={ets.length > 0}
              aberto={convertendo}
              aoAbrir={setConvertendo}
              aoEscolher={converterPara}
            />
            <Abrir aoReceber={receber} />
          </div>
          <Escolha
            rotulo="Linguagem"
            valor={lg}
            opcoes={LINGUAGENS.map(l => ({ v: l, nome: l.toUpperCase() }))}
            aoMudar={l => mudar({ lg: l })}
          />
          <Grupo rotulo="Zoom">
            <button className="botao" aria-label="Diminuir" onClick={() => setZoom(Math.max(1, pxmm / 1.25))}>
              −
            </button>
            <button className="botao" aria-pressed={zoom === null} onClick={() => setZoom(null)}>
              Ajustar
            </button>
            <button
              className="botao"
              aria-pressed={zoom === REAL}
              onClick={() => setZoom(REAL)}
              title="Aproximado: depende do seu monitor"
            >
              Tamanho real
            </button>
            <button
              className="botao"
              aria-label="Aumentar"
              onClick={() => setZoom(Math.min(40, pxmm * 1.25))}
            >
              +
            </button>
          </Grupo>
          <Colunas n={papel.colunas} aoMudar={porColunas} />
          <button
            className="botao"
            aria-pressed={arrastando}
            disabled={!folhas.length}
            onClick={() => {
              setArrastando(!arrastando)
              setAviso(!arrastando)
            }}
            title="Teste beta: arraste textos e códigos na etiqueta pra mudar a posição no código"
          >
            Arrastar <span className="beta">beta</span>
          </button>
          <Grupo rotulo="Ações">
            <button
              className="botao px-2.5!"
              disabled={!antes}
              aria-label="Desfazer"
              title="Desfazer"
              onClick={() => {
                if (!antes) return
                mudar(antes)
                setAntes(null)
              }}
            >
              <Voltar />
            </button>
            <button
              className="botao px-2.5!"
              aria-pressed={girar}
              aria-label="Girar 180°"
              title="Girar 180°: use se a sua impressora solta a etiqueta de ponta-cabeça"
              onClick={() => setGirar(!girar)}
            >
              <Girar />
            </button>
            <button
              className="botao px-2.5!"
              onClick={exportar}
              disabled={!folhas.length}
              aria-label="Salvar imagem"
              title="Salvar imagem (PNG)"
            >
              <Baixar />
            </button>
          </Grupo>
        </div>

        {arrastando && aviso && (
          <div
            role="status"
            className="mx-4 mt-3 flex items-start gap-3 rounded border border-marca bg-fundo px-3 py-2 text-tinta"
          >
            <span className="beta mt-0.5">beta</span>
            <p className="flex-1 text-[15px] leading-snug">
              Em teste. Clique e arraste um texto ou código de barras: a posição muda no código. A linha rosa
              mostra que alinhou com outro item (segure Alt pra soltar). Errou? Use o{' '}
              <b className="font-semibold">Desfazer</b> (seta de voltar). Confira numa impressão antes de
              usar.
            </p>
            <button className="font-medium text-marca" onClick={() => setAviso(false)}>
              Entendi
            </button>
          </div>
        )}
        <div ref={palco} className="relative m-4 min-h-[240px] flex-1 overflow-auto">
          {folhas.length ? (
            <Rolo
              folhas={folhas}
              papel={papel}
              dpi={dpi}
              pxmm={pxmm}
              calor={calor}
              linha={linha}
              aoEscolher={setLinha}
              arrastar={arrastando ? arrastar : undefined}
            />
          ) : (
            <div className="barra mx-auto mt-16 max-w-sm text-center text-[18px]">
              <p className="mb-4">
                {falha
                  ? `Não consegui ler: ${falha}`
                  : 'Solte o .txt aqui, cole o código ou comece de um modelo.'}
              </p>
              <button className="botao" onClick={() => setGaleria(true)}>
                Escolher um modelo
              </button>
            </div>
          )}
        </div>

        <div className="overflow-y-auto bg-fundo text-tinta lg:max-h-[46%]">
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2 border-b border-linha px-4 py-3">
            <label className="text-[14px] text-suave">
              Formato
              <select
                className="entrada mt-0.5 block w-52!"
                value={papel.formato ?? 'reta'}
                onChange={e =>
                  mudar({
                    papel: {
                      ...papel,
                      formato: e.target.value as Papel['formato'],
                      corpo: papel.corpo ?? Math.round(papel.larg * 0.62),
                    },
                  })
                }
              >
                <option value="reta">Reta</option>
                <option value="rabichoD">Rabicho à direita</option>
                <option value="rabichoE">Rabicho à esquerda</option>
                <option value="finoD">Rabicho fino à direita</option>
                <option value="finoE">Rabicho fino à esquerda</option>
              </select>
            </label>
            <Num
              r="Largura"
              u="mm"
              v={papel.larg}
              m={v => mudar({ papel: { ...papel, larg: Math.max(3, v) } })}
            />
            {temRabicho(papel) && (
              <Num
                r="Corpo"
                u="mm"
                v={corpoDe(papel)}
                m={v => mudar({ papel: { ...papel, corpo: Math.max(5, v) } })}
              />
            )}
            <Num
              r="Altura"
              u="mm"
              v={papel.alt}
              m={v => mudar({ papel: { ...papel, alt: Math.max(3, v) } })}
            />
            <Num r="Vão" u="mm" v={papel.vao} m={v => mudar({ papel: { ...papel, vao: Math.max(0, v) } })} />
            <Num
              r="Margem"
              u="mm"
              v={papel.margem}
              m={v => mudar({ papel: { ...papel, margem: Math.max(0, v) } })}
            />
            <label className="text-[14px] text-suave">
              Impressora
              <select
                className="entrada mt-0.5 block w-28!"
                value={dpi}
                onChange={e => setDpi(+e.target.value)}
              >
                <option value={203}>203 dpi</option>
                <option value={300}>300 dpi</option>
                <option value={600}>600 dpi</option>
              </select>
            </label>
            <label className="text-[14px] text-suave">
              Calor:{' '}
              {calorMao === null
                ? (ets[0]?.calorTexto ?? 'normal')
                : calor > 0.25
                  ? 'forte'
                  : calor < -0.25
                    ? 'fraco'
                    : 'normal'}
              <span className="mt-0.5 flex h-10 items-center gap-2">
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={calor}
                  onChange={e => setCalorMao(+e.target.value)}
                  className="w-28"
                  style={{ accentColor: 'var(--marca)' }}
                />
                {calorMao !== null && (
                  <button className="font-medium text-marca" onClick={() => setCalorMao(null)}>
                    Voltar
                  </button>
                )}
              </span>
            </label>
            <Papeis
              salvos={salvos}
              aoUsar={p => mudar({ papel: p })}
              aoSalvar={n => setSalvos([...salvos.filter(s => s.nome !== n), { nome: n, papel }])}
              aoApagar={n => setSalvos(salvos.filter(s => s.nome !== n))}
            />
          </div>

          <div className="grid gap-x-8 gap-y-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
            <div>
              {arq.notas && (
                <div className="mb-3 rounded border border-linha bg-campo px-3 py-2">
                  <div className="flex items-start justify-between gap-3">
                    <b className="font-semibold">
                      Convertido pra {lg.toUpperCase()}. Imprima uma de teste antes de usar.
                    </b>
                    <button
                      className="px-1 text-suave"
                      aria-label="Fechar recado da conversão"
                      onClick={() => mudar({ notas: undefined })}
                    >
                      ×
                    </button>
                  </div>
                  <ul className="list-disc pl-5 text-[15px]">
                    {arq.notas.map(n => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <h2 className="font-semibold">
                  {folhas.length === 0
                    ? 'Nada pra conferir ainda'
                    : graves
                      ? `${graves} ${graves > 1 ? 'problemas' : 'problema'} pra ver`
                      : 'Nada cortando'}
                </h2>
                {cortes.length > 1 && (
                  <button className="font-medium text-marca" onClick={() => consertar(cortes)}>
                    Corrigir todos os cortes
                  </button>
                )}
              </div>
              {motivo && (
                <p role="status" className="mt-1 text-corte">
                  {motivo}
                </p>
              )}
              <ul className="mt-1">
                {avisos.map((a, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <button
                      className="flex min-w-0 flex-1 gap-2 py-1 text-left leading-snug hover:underline disabled:cursor-default disabled:no-underline"
                      disabled={a.linha === undefined}
                      onClick={() => setLinha(a.linha ?? null)}
                    >
                      <b
                        className={
                          'shrink-0 font-semibold ' + (a.nivel === 'info' ? 'text-suave' : 'text-corte')
                        }
                      >
                        {a.nivel === 'erro' ? 'Erro' : a.nivel === 'alerta' ? 'Atenção' : 'Dica'}
                      </b>
                      <span>
                        {a.texto}
                        {a.linhas!.length > 0 && (
                          <span className="text-suave">
                            {' '}
                            {a.linhas!.length > 1 ? 'Linhas' : 'Linha'} {a.linhas!.map(l => l + 1).join(', ')}
                          </span>
                        )}
                      </span>
                    </button>
                    {a.itens!.length > 0 && (
                      <button className="botao h-8! px-3!" onClick={() => consertar([a])}>
                        Corrigir
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="text-[15px]">
              {sel.length ? (
                sel.slice(0, 3).map((s, i) => (
                  <p key={i} className="mb-2">
                    <b className="font-semibold">{s.it.tipo}</b>{' '}
                    <span className="break-words">{s.it.conteudo}</span>
                    <br />
                    <span className="text-suave">
                      X {mm(s.c.x)} mm ({Math.round(s.c.x)} pontos),{' '}
                      {lg === 'dpl' ? (
                        <>base {mm(s.h - s.c.y - s.c.h)} mm</>
                      ) : (
                        <>
                          Y {mm(s.c.y)} mm ({Math.round(s.c.y)} pontos)
                        </>
                      )}
                      <br />
                      {mm(s.c.w)} × {mm(s.c.h)} mm
                    </span>
                  </p>
                ))
              ) : (
                <p className="text-suave">
                  Clique em algo na etiqueta pra ver a linha do código e a posição.
                </p>
              )}
              {!arq.papel ? (
                folhas.length > 0 && (
                  <p className="text-suave">
                    Tamanho do papel estimado pelo código. Confira com a etiqueta na mão.
                  </p>
                )
              ) : (
                <button className="font-medium text-marca" onClick={() => mudar({ papel: null })}>
                  Estimar o papel de novo
                </button>
              )}
              {copias > folhas.length && (
                <p className="text-suave">
                  O arquivo manda imprimir {copias}. Aqui{' '}
                  {folhas.length > 1 ? `aparecem ${folhas.length}` : 'aparece 1'}.
                </p>
              )}
            </div>
          </div>
        </div>
      </main>

      {galeria && (
        <Modelos
          lgInicial={lg}
          temCodigo={!!arq.texto.trim()}
          aoFechar={() => setGaleria(false)}
          aoAbrir={abrirModelo}
          aoUsarPapel={m => {
            mudar({ papel: { ...m.papel } })
            setGaleria(false)
          }}
        />
      )}
      {solta && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-[#0d3b63ee] text-[32px] font-semibold text-white">
          Solte o arquivo aqui
        </div>
      )}
    </div>
  )
}

const Abrir = ({ aoReceber }: { aoReceber: (f: File[]) => void }) => (
  <label className="botao forte">
    Abrir .txt
    <input
      type="file"
      multiple
      accept=".txt,.zpl,.dpl,.epl,.prn,.lbl,text/plain"
      className="sr-only"
      onChange={e => {
        aoReceber([...(e.target.files ?? [])])
        e.target.value = ''
      }}
    />
  </label>
)
