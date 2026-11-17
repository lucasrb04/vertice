# Plano: alto contraste (R2)

> **Para agentes:** executar com `superpowers:executing-plans`, em TDD. Spec:
> `docs/superpowers/specs/2026-11-17-alto-contraste-design.md`.

**Objetivo:** botão "Alto contraste" no rodapé, persistido em cookie, renderizado pelo servidor, com
paleta de razão ≥ 7:1 e respeito a `prefers-contrast: more`.

## Tarefa 1. Cookie e leitura (`src/lib/contrast.ts`)

1. Escrever `tests/unit/contrast.test.ts` (`parseContrast`: `high`, `normal`, ausente, lixo) e ver falhar.
2. Implementar `CONTRAST_COOKIE`, `CONTRAST_MAX_AGE`, `parseContrast`. Ver passar.

## Tarefa 2. Tokens e paleta (`src/app/globals.css`)

1. Escrever `tests/unit/contrast-tokens.test.ts` (pares ≥ 7:1, foco/borda ≥ 3:1, bloco da mídia igual
   ao do atributo) e ver falhar (não há bloco).
2. Tokens novos no `:root` com os valores atuais; `stone-*`, sombras e categorias como variáveis;
   `--focus`, `--on-ipe`, `--tile-edge`; blocos de alto contraste; variante `contrast-more`. Ver passar.

## Tarefa 3. Componentes usam os tokens

Trocar `text-white`→`text-surface` sobre `bg-ink`, `bg-white`→`bg-surface`, hex soltos → tokens,
`text-ink`→`text-on-ipe` sobre `bg-ipe` (e onde o amarelo herda a cor), `outline-ink` de foco →
`outline-focus`, `CATEGORY_COLORS` → variáveis, borda `--tile-edge` no `ProjectTile`, V do
`BrandMark` com `--on-ipe`, borda `contrast-more:` no botão `secondary`. Conferir com
`grep` que não sobra cor fixa fora de `globals.css`, `global-error.tsx` e e-mails.

## Tarefa 4. Botão e layout

1. Escrever `e2e/alto-contraste.spec.ts` (spec, seção Testes) e ver falhar.
2. `src/components/layout/contrast-toggle.tsx`, `RootLayout` assíncrono com `cookies()`, botão no
   `SiteFooter`. Ver passar.

## Tarefa 5. Docs e verificação

`DESIGN_SYSTEM.md` (seção de alto contraste e tokens novos), `PRD.md` (RNF02), `DECISIONS.md` (D53,
complementa D28), roadmap (tabela, próximo D, registro da 4.6). Rodar
`pnpm lint && pnpm tsc --noEmit && pnpm test:unit && pnpm test:integration && pnpm test:e2e` e conferir
o modo no navegador (vitrine, processo, Kanban, diálogo).
