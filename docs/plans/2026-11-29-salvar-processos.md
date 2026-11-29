# Salvar processos — Plano de implementação

> **Execução:** inline (`superpowers:executing-plans`), em TDD.

**Objetivo:** o estudante logado salva e remove processos abertos e os vê no `/painel` (RF14, parte "salvar").

**Arquitetura:** tabela `saved_opportunities`; serviço em `src/lib/saved/service.ts`; actions em
`src/actions/saved.actions.ts`; botão cliente `src/components/vitrine/save-button.tsx` usado na página do processo, no
card e no painel.

**Spec:** `docs/superpowers/specs/2026-11-29-salvar-processos-design.md`

## Global Constraints

- Zod em toda action (`z.uuid()` no id); PK uuid; tokens do Ipê; textos em pt-BR.
- Limite `SAVED_LIMIT = 50`; mensagem `SAVED_LIMIT_REACHED = "Você já tem 50 processos salvos. Remova algum para salvar outro."`.
- Salvar exige processo aberto e público da instituição do usuário; senão `NotFoundError`.

## Review Focus

- Clique duplo/duas abas salvando ao mesmo tempo: uma linha só (índice único + `on conflict do nothing`).
- O botão do card fica acima do link esticado do título (`relative z-10`) e não navega ao ser clicado.
- Processo que encerra depois de salvo continua no painel como "Encerrado em …", com "Remover".
- Visitante na página do processo: link de login com `next`, nunca um botão que falha.
- Sessão expirada ao clicar: mensagem da action, estado do botão volta ao anterior.

---

### Task 1: Tabela e serviço

**Files:** `src/db/schema/saved.ts`, `src/db/schema/index.ts`, `drizzle/0012_*.sql`, `src/lib/saved/service.ts`,
`src/lib/validation/saved.ts`; testes `tests/integration/saved-service.test.ts`, `tests/integration/schema.test.ts`.

**Produz:**
- `saveOpportunity(user: AuthUser, input: unknown): Promise<void>`
- `unsaveOpportunity(user: AuthUser, input: unknown): Promise<void>`
- `savedIdsAmong(userId: string, opportunityIds: string[]): Promise<Set<string>>`
- `listSavedOpportunities(user: AuthUser, now?: Date): Promise<SavedItem[]>` com
  `SavedItem = { id, slug, title, projectName, projectAcronym, category, deadlineAt, isOpen, closedOn }`.

- [ ] Testes de integração da spec §4 (falham) → schema + migration (`pnpm drizzle-kit generate`) → serviço → passam → commit.

### Task 2: Actions

**Files:** `src/actions/saved.actions.ts`; teste em `tests/integration/actions.test.ts`.
`saveOpportunityAction(input: unknown)` e `unsaveOpportunityAction(input: unknown)` → `ActionResult`, com
`requireAuth` e `revalidatePath("/painel")`.

- [ ] Testes (sem sessão, id inválido) → actions → commit.

### Task 3: Telas

**Files:** `src/components/vitrine/save-button.tsx`, `src/components/vitrine/opportunity-card.tsx`,
`src/app/(public)/page.tsx`, `src/app/(public)/projeto/[slug]/page.tsx`, `src/app/(public)/processo/[slug]/page.tsx`,
`src/app/(student)/painel/page.tsx`; teste `e2e/salvar.spec.ts`.

- [ ] E2E da spec §4 (falha) → botão, card (prop opcional `save?: { saved: boolean }`), páginas → passa → commit.

### Task 4: Docs e fechamento

- [ ] D66 em DECISIONS, PRD RF14, ARCHITECTURE (tabela), roadmap (R7 feito, D67 livre, registro 4.6), backlog do TCC.
