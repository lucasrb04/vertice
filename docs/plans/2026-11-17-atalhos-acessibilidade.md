# Links de salto e teclas de atalho — plano de implementação

> **Para agentes:** use superpowers:executing-plans. Passos com checkbox (`- [ ]`).

**Objetivo:** links "Pular para o conteúdo" / "Pular para o menu" com `accesskey` 1 e 2 em todo o site.

**Arquitetura:** um componente de links no topo do `<body>` do layout raiz; destinos `#conteudo` (o
`<main>` do layout) e `#menu` (a barra do cabeçalho, presente em todas as larguras).

**Stack:** Next.js App Router, Tailwind v4, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-17-atalhos-acessibilidade-design.md`

## Restrições globais

- Rótulos exatos: "Pular para o conteúdo", "Pular para o menu".
- `accessKey="1"` → `#conteudo`; `accessKey="2"` → `#menu`.
- Visual de foco do DESIGN_SYSTEM: contorno 3px `ink`; links visíveis como botão escuro de 44px.

## Foco da revisão

1. Celular (360 px): `#menu` precisa existir e estar visível, já que o `<nav>` antigo era `hidden`.
2. Testes que procuram `getByRole("main")` continuam achando um só `main`.
3. O `<main>` focado não pode ganhar contorno de 3px em volta da página inteira.
4. Visitante sem sessão e usuário logado têm o mesmo destino `#menu`.

---

### Tarefa 1: links de salto e destinos

**Arquivos:**
- Criar: `src/components/layout/skip-links.tsx`
- Alterar: `src/app/layout.tsx`, `src/components/layout/site-header.tsx`
- Teste: `e2e/acessibilidade-atalhos.spec.ts`

- [x] **Passo 1:** escrever `e2e/acessibilidade-atalhos.spec.ts` com os casos da spec (§Testes),
  usando `insertProcess` e `/api/test-auth/login` como em `e2e/kanban.spec.ts`.
- [x] **Passo 2:** `pnpm test:e2e e2e/acessibilidade-atalhos.spec.ts` → FALHA (link inexistente).
- [x] **Passo 3:** implementar `SkipLinks()` e os destinos conforme a spec (§O que muda).
- [x] **Passo 4:** rodar o arquivo de novo → PASSA; rodar `pnpm test:e2e` inteiro → sem regressão.
- [x] **Passo 5:** `pnpm lint && pnpm tsc --noEmit`; commit
  `feat(a11y): links de salto e teclas de atalho para conteúdo e menu`.

### Tarefa 2: documentação

- [x] Registrar D52 em `docs/DECISIONS.md`, citar no PRD (requisitos não funcionais) e no
  `docs/DESIGN_SYSTEM.md` (padrão de links de salto); atualizar a tabela e o "próximo número livre"
  do roadmap. Commit `docs: D52 links de salto e atalhos`.
