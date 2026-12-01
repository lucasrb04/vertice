# Explorar todos os processos, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a caixinha "Incluir encerrados" pela opção "Explorar todos" nas abas, convidar a explorar os anteriores no fim da lista de abertos e incentivar o contato nos processos encerrados.

**Architecture:** `situacao=todos` substitui `includeClosed`; `encerrados=1` vira `todos` no parser. As contagens das abas passam a contar também os encerrados e os projetos deles. Uma consulta pequena traz os 4 projetos do convite.

**Tech Stack:** Next.js App Router, Drizzle/Postgres, Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-explorar-todos-design.md`

## Global Constraints

- **Textos exatos (spec §2):**
  - opção e botão: "Explorar todos", "Explorar todos os processos";
  - título do convite: "Não encontrou o que procurava?";
  - título da aba: "N processos, abertos e anteriores";
  - card encerrado: "Pergunte ao projeto sobre novas vagas";
  - processo encerrado: "Muitos projetos aceitam voluntários fora do período de seleção. Pergunte à equipe sobre novas vagas.";
  - link para o projeto: "Ver o projeto e outros processos".
- **D36:** aberto sempre antes de encerrado.
- **Contato:** nunca no HTML sem sessão em projeto sem responsável (D69).
- **Não atualizar Next nem dependências.**

## Review Focus

- **Link antigo:** `encerrados=1` abre "Explorar todos" e `vitrineHref` nunca mais escreve `encerrados`.
- **Contadores:** com a aba "todos" escolhida, as contagens ignoram a aba e somam abertos e encerrados.
- **Ordem em "todos":** em "Mais recentes", encerrados pelo encerramento mais recente; nas demais ordenações, abertos antes.
- **Convite:** não aparece na aba "todos", nem sem encerrados, nem fora da última página.
- **Zero resultados:** a busca em "todos" não é registrada como busca sem resultado, como antes com `encerrados=1`.

---

### Task 1: Parâmetros e consultas

**Files:** `src/lib/public/search-params.ts`, `src/lib/public/queries.ts`, `src/lib/search/zero-results.ts`; testes `tests/unit/vitrine-params.test.ts`, `tests/integration/public-queries.test.ts`, `tests/integration/zero-results.test.ts`.

**Interfaces (produz):**
- `VITRINE_SITUATIONS = ["", "encerrando", "em-breve", "todos"]`; `VitrineParams` sem `includeClosed`.
- `SituationCounts = { open: number; closing: number; soon: number; closed: number; closedProjects: number }`.
- `searchOpportunities(...)` devolve também `closedPreview: { name: string; acronym: string | null; category: ProjectCategory }[]` (até 4; vazio na aba "todos").

- [ ] **Testes primeiro:**
  - `encerrados=1` vira `situation: "todos"`; `situacao=todos` vale;
  - `vitrineHref` escreve `situacao=todos`;
  - contagens com `{ open, closing, soon, closed, closedProjects }`;
  - "todos" em "Mais recentes": encerrados pelo encerramento mais recente;
  - `closedPreview` com até 4 projetos, mais recente primeiro, vazio em "todos";
  - zero resultados não grava em "todos".
- [ ] **Implementação** e testes verdes.

### Task 2: Vitrine

**Files:**
- `src/components/vitrine/situation-tabs.tsx`
- `src/components/vitrine/filters.tsx`
- `src/components/vitrine/explore-invite.tsx` (novo)
- `src/components/vitrine/opportunity-card.tsx`
- `src/app/(public)/page.tsx`
- `src/app/(public)/processo/[slug]/page.tsx`

**Testes:** `e2e/processos.spec.ts` e `e2e/acessibilidade-axe.spec.ts`.

- [ ] **E2E primeiro:**
  - com 1 aberto e 1 encerrado, a home mostra o aberto e o convite;
  - "Explorar todos os processos" leva a `situacao=todos` com os dois, o aberto antes;
  - o card encerrado diz "Pergunte ao projeto sobre novas vagas";
  - a caixinha "Incluir encerrados" não existe;
  - a página do processo encerrado mostra o texto de incentivo;
  - axe sem violações na aba "todos", com o convite visível na home.
- [ ] **Implementação** e E2E verde.

### Task 3: Documentação e suíte

- [ ] **`docs/DECISIONS.md`:** D70, com nota na D36.
- [ ] **`docs/DESIGN_SYSTEM.md`:** abas e convite.
- [ ] **`docs/PRD.md`**, se citar "incluir encerrados".
- [ ] **Suíte completa:** `pnpm lint && pnpm tsc --noEmit`, `pnpm test:coverage`, `pnpm test:e2e`.
