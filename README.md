# Visualizador de etiquetas

Veja como a etiqueta **ZPL**, **DPL** ou **EPL** vai sair antes de gastar papel. Solte o `.txt` na tela e pronto: roda tudo no navegador e não envia nada pra fora.

![Tela do visualizador](docs/tela.png)

## O que faz

- Desenha a etiqueta em tamanho proporcional, com régua em milímetros
- Avisa o que vai cortar e o código de barras inválido, com a linha do erro
- Simula o calor da impressora, de falhado a estourado
- Troca os `<campos>` do sistema por dados de teste
- **Corrigir:** move ou diminui o que está cortando, direto no código
- **Arrastar (beta):** puxe um texto ou código de barras na etiqueta e a posição muda no código, com guias de alinhamento
- **Converter:** passa a etiqueta de ZPL, DPL ou EPL pra outra linguagem
- Adiciona e remove colunas direto no código
- Traz modelos prontos de joia, roupa, produto, caixa e envio
- Salva a simulação em PNG

| Linguagem | Impressoras |
| --------- | ----------- |
| ZPL e EPL | Zebra       |
| DPL       | Datamax     |

## Modelos prontos

![Modelos prontos](docs/modelos.png)

Os modelos ficam em `src/modelos.ts`, com as medidas em mm. Pra criar outro, copie um da lista e mude os números. Use só dados fictícios.

## Rodar

```bash
npm install
npm run dev
```

| Comando               | O que faz                                        |
| --------------------- | ------------------------------------------------ |
| `npm run dev`         | Abre em modo de desenvolvimento                  |
| `npm run build`       | Gera a versão de produção em `dist/`             |
| `npm run build:unico` | Gera um único `.html`, que abre com dois cliques |

## Estrutura

```
src/
├── App.tsx        tela principal
├── modelos.ts     modelos prontos
├── motor/         lê o código e desenha os pontos
│   ├── zpl.ts, dpl.ts, epl.ts
│   ├── barras.ts
│   ├── colunas.ts
│   ├── converter.ts
│   ├── corrigir.ts
│   └── render.ts
└── ui/            editor, rolo e janelas
```

## Limites

- As letras são parecidas com as da impressora, não idênticas.
- O efeito do calor é aproximado.
- Etiqueta convertida fica parecida, não idêntica: as letras de cada linguagem são diferentes. Imprima uma de teste.
- Imagem ou fonte gravada na memória da impressora não aparece.

## Feito com

React, TypeScript, Vite, Tailwind CSS e [bwip-js](https://github.com/metafloor/bwip-js).
