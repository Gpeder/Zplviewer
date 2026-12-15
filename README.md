# Visualizador de etiquetas (ZPL e DPL)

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

## Onde fica cada coisa

- `src/motor/zpl.ts`: lê ZPL
- `src/motor/dpl.ts`: lê DPL
- `src/motor/barras.ts`: códigos de barras
- `src/motor/render.ts`: desenha os pontos e o efeito do calor
- `src/motor/index.ts`: estima o papel e acha o que corta
- `src/motor/campos.ts`: `<campos>` e valores de exemplo

## Limites

- As letras são parecidas com as da impressora, não idênticas.
- O efeito do calor é aproximado.
- No DPL, a posição do número impresso embaixo do código (letra maiúscula, ex.: `1F`) é estimada.
- Imagem ou fonte gravada na memória da impressora não aparece.
