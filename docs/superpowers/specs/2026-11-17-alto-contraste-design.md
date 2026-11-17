# Alto contraste (R2, V2, RNF02)

Rodada R2 de `docs/plans/2026-11-17-roadmap-requisitos-tcc.md`. O autor dispensou as perguntas e
aceitou as recomendações do roadmap (2026-11-17).

## Intenção

Quem tem baixa visão liga um modo de alto contraste em qualquer página, com um botão alcançável por
teclado, e o site lembra a escolha nas próximas visitas, já renderizando no modo certo (sem piscar).
Quem já pede mais contraste ao sistema (`prefers-contrast: more`) recebe o modo sem precisar clicar.

## Decisões

1. **Paleta à moda do eMAG:** fundo preto, texto branco, o amarelo `ipe` (`#f4bf3a`, o mesmo da
   identidade) em fundos e no foco, com texto preto sobre ele. Selos com fundo suave perdem o fundo e
   ficam com a tinta clara da cor (verde da bolsa, laranja do prazo, rosa, vermelho). O quadrado do
   projeto fica sem preenchimento, com borda e sigla na cor clara da categoria. Sombras viram contorno.
   Todo par de texto e fundo do modo tem razão ≥ 7:1 (WCAG AAA); foco e bordas, ≥ 3:1.
2. **Botão no rodapé** (`site-footer.tsx`), em todas as larguras: o rodapé existe em todas as
   páginas (layout único) e não disputa espaço com o cabeçalho. O menu do celular só existe com
   sessão, por isso não recebe o botão.
3. **Sem piscar:** todas as páginas já são dinâmicas (o cabeçalho lê a sessão), então o
   `RootLayout` lê o cookie `vertice-contrast` com `cookies()` e escreve `data-contrast` no `<html>`.

## O que muda

- **`src/lib/contrast.ts`** (novo): nome do cookie, `parseContrast(valor)` → `"high" | "normal" | null`
  e o `max-age` (1 ano).
- **`src/app/layout.tsx`**: `async`; `data-contrast` no `<html>` quando o cookie é válido; passa o
  valor ao rodapé.
- **`src/components/layout/contrast-toggle.tsx`** (novo, cliente): `<button aria-pressed>` "Alto
  contraste". Estado efetivo = cookie, ou, sem cookie, `matchMedia("(prefers-contrast: more)")`. O
  clique troca `data-contrast` no `<html>` na hora e grava o cookie (`path=/`, `SameSite=Lax`,
  `Secure` em https). Desligar com o sistema pedindo mais contraste grava `normal`, que vence a mídia.
- **`src/app/globals.css`**:
  - tokens novos para o que estava escrito à mão: `--line-soft` (`#f0ebe2`), `--chip` (`#ece7dd`),
    `--verified` (`#2350b5`), `--danger-soft-hover`, `--ipe-soft-hover`, `--on-ipe` (texto sobre o
    amarelo), `--focus` (contorno de foco), `--tile-edge` (borda do quadrado do projeto), as cores das
    sete categorias (`--cat-<x>-bg`/`-ink`) e a escala `stone-*` como variáveis;
  - as sombras `shadow-card`/`shadow-card-hover` apontam para variáveis (`--elev-card`…);
  - bloco `:root[data-contrast="high"]` com a paleta e o mesmo bloco dentro de
    `@media (prefers-contrast: more)` em `:root:not([data-contrast="normal"])`;
  - variante `contrast-more:` para ajustes pontuais (borda no botão `secondary`).
  No modo normal nada muda de cor: os tokens novos têm os valores que estavam no código.
- **Componentes**: `text-white` sobre `bg-ink` vira `text-surface`; `bg-white` vira `bg-surface`; hex
  soltos viram tokens; `text-ink` sobre `bg-ipe` vira `text-on-ipe`; `outline-ink` de foco vira
  `outline-focus`; `CATEGORY_COLORS` aponta para as variáveis; `BrandMark` desenha o V com `--on-ipe`.
- `global-error.tsx` (tela de falha com `<html>` próprio) e os e-mails ficam de fora.

## Critérios de aceitação

a) o botão alterna o modo em todas as páginas e a escolha persiste entre visitas;
b) textos, botões, selos de categoria e prazo e o foco continuam legíveis no modo;
c) o botão funciona por teclado e informa o estado a leitores de tela.

## Testes

- **Unidade** `tests/unit/contrast.test.ts`: `parseContrast` aceita só `high`/`normal`.
- **Unidade** `tests/unit/contrast-tokens.test.ts` (evidência de (b)): lê `globals.css`, resolve as
  variáveis do bloco de alto contraste sobre as do `:root` e confere, com a luminância relativa da WCAG,
  razão ≥ 7:1 em cada par de texto usado (tinta sobre fundo, selos, `on-ipe` sobre `ipe`, categorias,
  escala `stone`) e ≥ 3:1 para foco e bordas; confere também que o bloco da mídia é igual ao do
  atributo.
- **E2E** `e2e/alto-contraste.spec.ts`:
  - clicar liga (`data-contrast="high"`, `aria-pressed="true"`, fundo do `<body>` preto); recarregar
    mantém; outra página já abre no modo (vale como "todas as páginas", o rodapé é do layout único);
    desligar e recarregar volta ao normal (a);
  - por teclado (foco no botão, Enter e Espaço alternam); nome acessível "Alto contraste" com
    `aria-pressed` (c);
  - com `emulateMedia({ contrast: "more" })` e sem cookie, o modo vem ligado e o botão pressionado;
    desligar grava `normal` e vence a mídia;
  - no modo, o contorno de foco é amarelo.

## Fora do escopo

Modo escuro (D28 segue). Conferência visual tela a tela: anotada no roadmap para a 4.6.
