# Links de salto e teclas de atalho (R1, V1, RNF02)

Rodada R1 de `docs/plans/2026-11-17-roadmap-requisitos-tcc.md`. O autor dispensou as perguntas e
aceitou as recomendações do roadmap (2026-11-17). Objetivo: o site ser bem acessível por teclado,
não uma auditoria.

## Intenção

Quem navega por teclado ou leitor de tela chega ao conteúdo sem atravessar o cabeçalho a cada
página, e volta ao menu de qualquer ponto, com as teclas de atalho que o eMAG convenciona (1 para
o conteúdo, 2 para o menu).

## O que muda

- **`src/components/layout/skip-links.tsx`** (novo): dois links, "Pular para o conteúdo"
  (`href="#conteudo"`, `accessKey="1"`) e "Pular para o menu" (`href="#menu"`, `accessKey="2"`).
  Primeiro filho do `<body>` em `src/app/layout.tsx`. Ficam `sr-only` e aparecem ao receber foco,
  no canto superior esquerdo, como botão escuro (`bg-ink text-surface`, raio e altura de 44px do
  DESIGN_SYSTEM). `<a>` simples, não `next/link`: é navegação na própria página.
- **Salto sem fragmento (revisão de código):** o clique (que a tecla de atalho também dispara) faz
  `preventDefault()` e foca o destino por JavaScript; o `href` fica para quem está sem JavaScript. Um
  salto por `#id` criaria uma entrada de histórico sem estado, que o roteador do App Router ignora no
  Voltar (a URL voltava e a página não). O destino recebe `tabindex="-1"` só até o próximo blur ou
  `pointerdown`: fixo, um clique em qualquer texto focaria o contêiner e o Tab seguinte voltaria ao
  topo. Com um diálogo modal aberto (destino dentro de `aria-hidden`), o salto não faz nada.
- **`<main id="conteudo">`** em `src/app/layout.tsx`, sem contorno de foco (o foco num
  contêiner não interativo só marca o ponto de partida do próximo Tab).
- **Menu:** o `<nav aria-label="Principal">` atual some no celular (`hidden sm:flex`). A barra inteira
  do cabeçalho (marca, links, menu da conta ou "Entrar") passa a ser o
  `<nav id="menu" aria-label="Principal">`, que existe em todas as larguras; o
  contêiner interno dos links vira `<div>`, para não haver navegação aninhada. Também sem contorno de
  foco no próprio contêiner.

Como só existe um layout (`src/app/layout.tsx`, que inclui `/admin`), isso cobre todas as áreas.
`global-error.tsx` tem `<html>` próprio e fica de fora: é a tela de falha geral.

## Critérios de aceitação

a) na vitrine, na página do processo, em `/publicar` e no Kanban, o primeiro Tab mostra o link;
b) Enter no link leva o foco ao conteúdo principal (ou ao menu);
c) o link não aparece para quem usa mouse sem foco por teclado;
d) em todos os layouts, a tecla de atalho 1 leva o foco ao conteúdo principal e a 2, ao menu.

## Testes

`e2e/acessibilidade-atalhos.spec.ts`:
- nas quatro páginas de (a): primeiro Tab foca "Pular para o conteúdo", visível; Enter leva o foco a
  `#conteudo`;
- segundo Tab foca "Pular para o menu"; Enter leva o foco a `#menu`; na largura de 360 px também;
- sem foco, os links não ocupam área visível (caixa de 1×1 px do `sr-only`);
- `accesskey` 1 e 2 nos links; `Alt+1` e `Alt+2` no Chromium levam o foco a `#conteudo` e `#menu`, nas
  quatro páginas;
- o salto não muda a URL nem o `history.length`, e salto → link → Voltar mostra a página certa;
- clicar no texto do conteúdo, antes ou depois de um salto, não foca o contêiner.

## Fora do escopo

Colisão de Alt+1/Alt+2 com a troca de abas do Chrome no Linux: conferência manual, anotada no
roadmap para a 4.6.
