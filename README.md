# Visualizador de etiquetas (ZPL, DPL e EPL)

Simula como a etiqueta vai sair na impressora. Funciona sem internet e não envia nada pra fora.

## Rodar

```bash
npm install
npm run dev
```

Para usar sem instalar nada, gere um arquivo só e abra com dois cliques:

```bash
npm run build:unico   # cria dist-unico/index.html
```

## Usar

1. Solte o `.txt` na tela ou cole o código.
2. Confira largura, altura e colunas do papel. Vêm estimadas pelo código.
3. Mude os `<campos>` pra testar nome comprido, preço alto etc.
4. Clique em algo na etiqueta pra achar a linha no código.

Colunas em arquivos separados (zpl1 a zpl4): solte os quatro juntos, ele junta.

## Colunas

**+ Adicionar** copia a 1ª coluna pro lado, já no código. Pra pôr várias de uma vez, digite o número e dê Enter. **−** tira a última coluna do código. **Desfazer** volta.

## Modelos prontos

O botão **Modelos** abre etiquetas prontas em ZPL, DPL ou EPL. **Só o papel** mantém o seu código e troca só as medidas.

Pra criar outro modelo, copie um da lista em `src/modelos.ts` e mude os números (em mm). A letra se ajusta ao espaço sozinha.

Use só dado de mentira nos modelos. Nada de produto ou cliente de verdade.

## Onde fica cada coisa

- `src/modelos.ts`: modelos prontos
- `src/motor/zpl.ts`: lê ZPL
- `src/motor/dpl.ts`: lê DPL
- `src/motor/epl.ts`: lê EPL
- `src/motor/barras.ts`: códigos de barras
- `src/motor/render.ts`: desenha os pontos e o efeito do calor
- `src/motor/index.ts`: estima o papel e acha o que corta
- `src/motor/campos.ts`: `<campos>` e valores de exemplo

## Limites

- As letras são parecidas com as da impressora, não idênticas.
- O efeito do calor é aproximado.
- No DPL, a posição do número impresso embaixo do código (letra maiúscula, ex.: `1F`) é estimada.
- Imagem ou fonte gravada na memória da impressora não aparece.
