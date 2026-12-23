# Esquadro

**Da foto ao projeto em MDF.** Você envia a foto de um móvel simples (ou só descreve o que quer), e o Esquadro monta o modelo 3D e entrega o que a marcenaria precisa: lista de corte, plano de corte nas chapas, mapa de furação e lista de ferragens.

Nasceu de uma necessidade pequena: fazer um nicho simples, sob medida, para impressoras. A ideia foi pedir ao Claude uma aplicação que usasse IA para ajudar a projetar móveis simples em MDF.

**Experimente:** https://claude.ai/artifact/6veL6hQLwfuTb549VkcCLL

## O que faz

- **Foto, texto ou os dois.** O Claude lê a foto e estima o móvel. Um campo de texto permite pedir ajustes, como "com 4 gavetas, 1,60 m de largura, acabamento nogueira". Quando o texto contraria a foto, vale o texto.
- **Fiel às proporções da foto.** Gavetas, portas e nichos de alturas diferentes são lidos e modelados com a altura de cada um, em qualquer ordem (por exemplo, gavetas pequenas em cima e uma porta embaixo). O número de folhas de cada porta (uma ou duas) e o lado das dobradiças também vêm da foto e podem ser trocados na aba *Medidas*.
- **Larguras de coluna sem erro de perspectiva.** Na foto, o lado mais próximo da câmera parece maior. O Claude marca os cantos da frente do móvel e as divisórias, e o app calcula a largura de cada coluna por geometria, com a perspectiva corrigida.
- **Conferência com o desenho.** Uma segunda leitura compara a foto com um desenho frontal do projeto gerado e corrige as diferenças. Dá para desligar, e custa uma chamada a mais.
- **Pedir ajustes depois.** Com o projeto aberto, a aba *Medidas* tem o cartão "Pedir um ajuste". O Claude altera só o que foi pedido, e dá para desfazer até 10 ajustes.
- **Modelos prontos.** Aparador, estante, criado-mudo, rack, cômoda, mesa lateral, banco e mesa de jantar, para começar sem foto.
- **Modelo 3D.** Vista explodida, portas e gavetas que abrem, raio-X, cotas e vistas de frente, lado e topo. Tocar numa peça mostra os dados dela.
- **Medidas editáveis.** Largura, altura, profundidade, espessura do MDF (15, 18 ou 25 mm), acabamento, puxadores, base, colunas, gavetas, portas e prateleiras.
- **Lista de corte.** Peças consolidadas com comprimento, largura, espessura, sentido do veio e fita de borda. Exporta em CSV ou texto.
- **Plano de corte.** Encaixe das peças nas chapas, com espessura da serra, refilo e respeito ao veio.
- **Mapa de furação.** Cavilhas 8×30, caneco de dobradiça Ø35, pinos de prateleira Ø5 (sistema 32), com a posição de cada furo a partir das bordas da peça.
- **Ferragens.** Dobradiças, corrediças telescópicas, puxadores, cavilhas, pinos e metros de fita.

Tudo em português do Brasil, com interface pensada para o celular e também para o computador.

## Como a IA entra

A IA só faz a leitura inicial: transforma a foto e o texto em parâmetros (família do móvel, medidas, colunas, gavetas, acabamento). **Todo o resto é determinístico**, calculado por um motor paramétrico em JavaScript (`engine.js`). Por isso o mesmo projeto sempre gera as mesmas peças, furos e chapas, e você pode editar qualquer número à mão.

Em uma foto, a IA mede proporções em duas etapas: primeiro anota pontos da imagem (cantos da frente, divisórias) e as alturas de cada gaveta, porta e nicho; depois o app converte esses pontos em larguras de coluna com uma homografia (`colunasPorGeometria` em `engine.js`). Se os pontos não formarem algo coerente, vale a leitura visual do Claude. A conferência final compara o desenho frontal do modelo com a foto.

As medidas vindas de uma foto são **estimativas**: uma foto não tem escala. Informe uma medida real na tela inicial para que as demais acompanhem as proporções.

## Rodando

Não há build nem dependências. O three.js é carregado por CDN.

```bash
git clone https://github.com/joaoli13/Esquadro.git
cd Esquadro
python3 -m http.server 8080   # ou: npm start
# abra http://localhost:8080
```

Também funciona abrindo o `index.html` direto no navegador.

### Fora do Claude

A leitura de foto e os ajustes por texto usam a capacidade `sample` do ambiente de artefatos do Claude (`window.claude.use('sample')`), e o botão de CSV usa `downloads`. Fora desse ambiente:

- o app abre normalmente, e os **modelos prontos e a edição manual funcionam por inteiro**;
- foto e texto mostram um aviso de que o Claude não está disponível;
- o botão de baixar CSV não aparece, mas "Copiar lista" continua funcionando.

Para ligar a IA em outro lugar, substitua `getSample()` em `app.js` por uma função que devolva um objeto com `json(prompt, { images, signal })`, chamando a API do modelo de visão de sua escolha. O restante do código só espera um JSON no formato descrito em `ESQUEMA` (`app.js`).

## Estrutura

| Arquivo | Função |
| --- | --- |
| `index.html` | Interface, estilos e carregamento dos scripts |
| `app.js` | Estado, telas, chamada à IA, painéis de medidas, corte, furação e lista |
| `engine.js` | Motor paramétrico: gera peças, furos, fitas, ferragens, plano de corte e exportações |
| `viewer.js` | Visualizador 3D (three.js): texturas, cotas, explosão, portas e gavetas |
| `tests/` | Testes do motor: modelos prontos, combinações aleatórias, faixas de alturas diferentes, folhas de porta e geometria das colunas |

### O motor, em resumo

- Unidades em milímetros. Eixos: x é a largura, y a altura e z a profundidade, com a frente em +z.
- Cada coluna do armário é uma lista de faixas, de cima para baixo: `{ t: 'gaveta' | 'porta' | 'vao', h: fração da altura, prat: n, folhas: 0 | 1 | 2, lado: '' | 'esq' | 'dir' }`. O formato antigo (`gavetas`, `resto`, `prateleiras`) continua aceito e é convertido.
- Duas famílias: `mesa` (tampo sobre pés ou painéis, com saia, travessas e prateleira inferior opcional) e `armario` (laterais, base, tampo, fundo em rasgo, divisórias, prateleiras, portas e gavetas).
- Fita de borda, cavilhas e ferragens são derivadas da geometria: as bordas expostas recebem fita e os encontros entre peças recebem cavilhas.
- O plano de corte usa corte tipo guilhotina, testando várias heurísticas de encaixe e ordenação e ficando com a que gasta menos chapa.
- A espessura da serra é de 3 mm e o refilo é de 10 mm por padrão. A chapa padrão é a de 2750 × 1840 mm, e há outros tamanhos disponíveis.

## Testes

```bash
npm test
```

Confere os modelos prontos e roda 400 combinações aleatórias de medidas. Em cada caso, verifica que as peças têm dimensões válidas, que os furos caem dentro das peças, que o plano de corte cabe na chapa sem sobreposição e que nenhuma peça se perde.

Há ainda testes específicos: 500 combinações aleatórias de faixas (alturas respeitadas, qualquer ordem, sem peças colidindo), folhas de porta e a geometria das colunas, que recupera a largura real de uma câmera simulada com perspectiva, mesmo com ruído de 1% nos pontos.

## Aviso

O Esquadro ajuda a planejar, mas **não substitui a conferência de quem vai cortar e montar**. Confira medidas, espessuras reais da chapa, ferragens e a resistência do móvel para o uso previsto antes de cortar o MDF.

## Licença

[MIT](LICENSE).
