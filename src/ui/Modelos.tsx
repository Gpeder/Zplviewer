import { useEffect, useMemo, useRef, useState } from 'react'
import { imprimir, ler, LINGUAGENS, trocarCampos, exemplo, acharCampos, type Linguagem } from '../motor'
import { gerar, MODELOS, type Modelo } from '../modelos'
import { Formas } from './Formas'
import { Tinta } from './Rolo'

export function Modelos({
  lgInicial,
  temCodigo,
  aoAbrir,
  aoUsarPapel,
  aoFechar,
}: {
  lgInicial: Linguagem
  temCodigo: boolean
  aoAbrir: (m: Modelo, lg: Linguagem) => void
  aoUsarPapel: (m: Modelo) => void
  aoFechar: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [lg, setLg] = useState(lgInicial)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const grupos = [...new Set(MODELOS.map(m => m.grupo))]
  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      onClick={e => {
        if (e.target === ref.current) ref.current?.close()
      }}
      className="m-auto max-h-[90vh] w-[min(980px,94vw)] overflow-y-auto rounded-md bg-fundo p-0 text-tinta backdrop:bg-black/60"
      aria-labelledby="tit-modelos"
    >
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-linha bg-fundo px-5 py-3">
        <h2 id="tit-modelos" className="mr-auto text-[20px] font-semibold">
          Modelos prontos
        </h2>
        <div role="group" aria-label="Linguagem do modelo" className="flex gap-1">
          {LINGUAGENS.map(l => (
            <button
              key={l}
              className={'botao ' + (lg === l ? 'forte' : '')}
              aria-pressed={lg === l}
              onClick={() => setLg(l)}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <button className="botao" onClick={() => ref.current?.close()}>
          Fechar
        </button>
      </div>
      <div className="px-5 pb-6">
        {grupos.map(g => (
          <section key={g}>
            <h3 className="mt-5 mb-2 font-semibold text-suave">{g}</h3>
            <ul className="grid gap-4 md:grid-cols-2">
              {MODELOS.filter(m => m.grupo === g).map(m => (
                <li key={m.id} className="flex flex-col overflow-hidden rounded border border-linha">
                  <Miniatura m={m} lg={lg} />
                  <div className="flex flex-wrap items-center gap-2 p-3">
                    <b className="mr-auto font-semibold">{m.nome}</b>
                    {temCodigo && (
                      <button
                        className="botao"
                        onClick={() => aoUsarPapel(m)}
                        title="Mantém o seu código e troca só o papel"
                      >
                        Só o papel
                      </button>
                    )}
                    <button className="botao forte" onClick={() => aoAbrir(m, lg)}>
                      Abrir
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-5 text-[15px] text-suave">
          Vão e margem mudam de um fabricante pra outro. Confira com a etiqueta na mão.
        </p>
      </div>
    </dialog>
  )
}

function Miniatura({ m, lg }: { m: Modelo; lg: Linguagem }) {
  const p = m.papel,
    W = p.margem * 2 + p.colunas * p.larg + (p.colunas - 1) * p.vao
  const pxmm = Math.min(Math.min(400, innerWidth * 0.94 - 70) / (W + 4), 170 / (p.alt + 4), 6)
  const folha = useMemo(() => {
    const src = gerar(m, lg, 203)
    const et = ler(
      trocarCampos(
        src,
        Object.fromEntries(acharCampos(src).map(c => [c, m.valores[c] ?? exemplo(c, src, lg)])),
      ),
      lg,
      203,
    )[0]
    return {
      et,
      imp: imprimir(et, (W / 25.4) * 203, (p.alt / 25.4) * 203, false),
      cortados: new Set<number>(),
    }
  }, [m, lg])
  return (
    <div className="mesa grid h-[196px] place-items-center overflow-hidden max-[460px]:h-auto max-[460px]:py-4">
      <div className="forro max-w-full" style={{ padding: 2 * pxmm }}>
        <div className="relative" style={{ width: W * pxmm, height: p.alt * pxmm }}>
          <Formas papel={p} pxmm={pxmm} />
          <Tinta folha={folha} escala={(pxmm * 25.4) / 203} calor={0} />
        </div>
      </div>
    </div>
  )
}
