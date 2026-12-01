# Importação: contato, contínuo e histórico, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aceitar na importação processos sem link (inscrição pelo contato), sem prazo (inscrições contínuas) e encerrados (histórico), e mostrar o contato de projeto sem responsável só a quem está logado.

**Architecture:** Duas mudanças de banco: a coluna `apply_by_contact` e `deadline_at` passando a aceitar nulo. O schema de vaga ganha o modo `imported`, que relaxa canal e prazo. O resto acompanha o `Date | null`, e o tsc lista cada ponto. O contato é decidido no servidor por uma função pura.

**Tech Stack:** Next.js App Router, Drizzle/Postgres, Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-importacao-contato-continuo-design.md`

## Global Constraints

- **Textos exatos:**
  - "Inscrições contínuas" (selo).
  - "Inscrições contínuas, sem prazo final" (linha de prazo).
  - "Pelo contato do projeto" (card).
  - "Inscrição pelo contato do projeto" (título do bloco).
  - "As instruções estão na descrição."
  - "Entre com sua conta UNIFEI para ver o contato".
  - Avisos da prévia: "Prazo encerrado: entra como histórico.", "Sem prazo: inscrições contínuas, fica aberto até ser encerrado.", "Sem link: inscrição pelo contato do projeto."
  - "Contínuo" na tabela da prévia.
- **Wizard intocado:** prazo obrigatório e não passado, e link ou plataforma (D34, D35).
- **Contato:** o e-mail de projeto sem responsável nunca vai no HTML sem sessão.
- **Não atualizar Next nem dependências.**

## Review Focus

- **Ordenação com prazo nulo:** contínuo aberto depois dos abertos com prazo e antes dos encerrados. Vale para a vitrine (sort "deadline"), o projeto, os salvos e o painel do projeto.
- **Status com prazo nulo:** `isOpportunityOpen` e `openOpportunitySql` iguais para prazo nulo, e `closedOnDate` com prazo nulo e sem `closedAt` dando nulo.
- **Duplicata:** chave com `externalUrl` e prazo nulos, comparada com o banco.
- **Wizard:** o duplicar de um processo contínuo (`dayFromDeadline(null)`) preenche o prazo vazio, e o wizard volta a pedir o prazo.
- **Contato:** a página do processo e a do projeto sem sessão não contêm o e-mail no HTML.

---

### Task 1: Banco e regra de aberto

**Files:**
- Modify: `src/db/schema/opportunities.ts`
- Modify: `src/lib/opportunities/status.ts`
- Create: `drizzle/0014_*.sql` (via `pnpm drizzle-kit generate --name importacao_contato_continuo`)
- Test: `tests/integration/schema.test.ts`, `tests/unit/opportunity-status.test.ts` (ou o arquivo existente), `tests/integration/opportunity-status-sql.test.ts`

- [ ] **Schema e CHECK:** `applyByContact: boolean("apply_by_contact").notNull().default(false)`; `deadlineAt` sem `.notNull()`; CHECK `internal OR external_url IS NOT NULL OR apply_by_contact`.
- [ ] **Testes primeiro:**
  - o banco aceita vaga só com `applyByContact`;
  - o banco recusa vaga sem nenhum dos três canais;
  - o banco aceita `deadlineAt` nulo;
  - `isOpportunityOpen` e o SQL tratam prazo nulo como aberto;
  - `closedOnDate` com prazo nulo dá `closedAt ?? null`.
- [ ] **Implementação:** `deadlineAt: Date | null` nos tipos de status; o SQL fica `(deadline_at IS NULL OR deadline_at > now)`.
- [ ] **Verificação:** rodar os testes, depois `pnpm tsc --noEmit` e anotar os erros que viram a Task 3.

### Task 2: Validação no modo importado e rótulos

**Files:**
- Modify: `src/lib/validation/opportunity.ts`
- Modify: `src/lib/public/labels.ts`
- Modify: `src/lib/projects/labels.ts`
- Create: `src/lib/public/contact.ts`
- Test: `tests/unit/validation-opportunity.test.ts`, `tests/unit/public-labels.test.ts`, `tests/unit/public-contact.test.ts`

**Interfaces:**
- Produz: `makeOpportunitySchema({ today, imported?: boolean })`, com saída `deadline: string | null` e `applyByContact: boolean`.
- Produz: `deadlineChip(deadlineAt: Date | null)`, `deadlineLabel(day: Date | string | null)`, `applicationRouteLabel(card)` com o terceiro caso e `contactForViewer(project: { contactEmail: string; unclaimed: boolean }, signedIn: boolean): string | null`.

- [ ] **Testes do schema:**
  - `imported`, prazo vazio: `deadline` vira `null`;
  - `imported`, prazo passado: aceito;
  - `imported`, sem link: `applyByContact` true;
  - não importado: prazo vazio dá erro, sem canal dá `NO_CHANNEL`, e `applyByContact` sai sempre false;
  - com prazo nulo, as datas cruzadas não reclamam.
- [ ] **Testes dos rótulos:**
  - `deadlineChip(null)` dá `{ text: "Inscrições contínuas", urgent: false }`;
  - `deadlineLabel(null)` dá "Inscrições contínuas, sem prazo final";
  - sem link e sem plataforma, o rótulo do card é "Pelo contato do projeto";
  - `contactForViewer`: projeto com responsável mostra sempre; sem responsável, só logado.
- [ ] **Implementação** e testes verdes.

### Task 3: Prazo nulo no resto do sistema

**Files:** os que o tsc apontar. Esperados:
- `src/lib/public/queries.ts` (ordenação "deadline" e `getPublicProject`)
- `src/lib/saved/service.ts`
- `src/lib/projects/queries.ts`
- `src/lib/projects/service.ts`
- `src/lib/opportunities/service.ts`
- `src/lib/alerts/service.ts`
- `src/lib/projects/share.ts`
- `src/components/vitrine/opportunity-card.tsx`
- `src/components/vitrine/schedule.tsx`
- `src/components/projects/opportunity-row.tsx`
- `src/app/(student)/painel/page.tsx`
- `src/app/(public)/processo/[slug]/page.tsx`

- [ ] **Testes primeiro** (integração, `tests/integration/public-queries.test.ts` e `saved-*.test.ts`):
  - contínuo aberto aparece na vitrine sem "incluir encerrados";
  - na ordenação por prazo, fica depois do aberto com prazo e antes do encerrado;
  - no projeto, vem entre os abertos, no fim.
  - Também `tests/integration/project-queries.test.ts` para o painel.
- [ ] **Implementação:**
  - `insertOpportunity` e a atualização gravam `deadline === null ? null : deadlineFromDay(deadline)`;
  - o duplicar usa `""` para prazo nulo;
  - a ordenação SQL usa `nulls last` dentro dos abertos;
  - a ordenação JS põe o nulo por último entre os abertos;
  - o card e o painel mostram o selo contínuo sem data;
  - o cronograma omite a linha;
  - o compartilhamento usa `deadlineLabel(null)`;
  - nos alertas, o nulo vai por último no desempate.
- [ ] **Verificação:** `pnpm tsc --noEmit` limpo; testes de integração verdes.

### Task 4: Importação

**Files:**
- Modify:
  - `src/lib/import/columns.ts`
  - `src/lib/import/rows.ts`
  - `src/lib/import/messages.ts`
  - `src/lib/import/service.ts`
  - `src/lib/import/template.ts`
  - `src/components/admin/import-report.tsx`
  - `docs/importacao/*`
- Test: `tests/unit/import-rows.test.ts`, `tests/unit/import-template.test.ts`, `tests/integration/import-service.test.ts`

- [ ] **Testes primeiro:**
  - linha sem link: válida, `applyByContact`;
  - prazo vazio: válida, `deadline` null;
  - `indeterminado`: "processo_prazo: Data inválida.";
  - prazo passado: válida;
  - publicar grava os três casos;
  - avisos na prévia;
  - duplicata com prazo e link nulos, no arquivo e no banco.
- [ ] **Implementação:**
  - `rows.ts` com `imported: true` e sem `EXTERNAL_URL_REQUIRED`;
  - `columns.ts`: link e prazo não obrigatórios, dicas novas;
  - `template.ts`: regras novas da spec §2.6;
  - avisos no `planImport` (prazo < hoje; prazo nulo; sem link);
  - `ImportRowReport.deadline: string | null`, mostrado como "Contínuo".
- [ ] **Docs:** regenerar `docs/importacao/` (o teste de igualdade cobre).

### Task 5: Páginas públicas

**Files:**
- Modify:
  - `src/app/(public)/processo/[slug]/page.tsx`
  - `src/app/(public)/projeto/[slug]/page.tsx`
  - `src/lib/public/queries.ts` (devolver `applyByContact`)
- Test: `e2e/importar.spec.ts`

- [ ] **E2E primeiro:** importar CSV com uma linha sem link e sem prazo. Anônimo na página do processo:
  - vê "Inscrições contínuas" e "Inscrição pelo contato do projeto";
  - vê o link "Entre com sua conta UNIFEI para ver o contato";
  - o HTML não contém o e-mail.

  Logado, vê o e-mail. Na página do projeto, a mesma regra.
- [ ] **Implementação:** bloco de contato no aside (só quando aberto, `applyByContact` e sem link); contato do projeto via `contactForViewer`.
- [ ] **Verificação:** E2E verde.

### Task 6: Documentação

- [ ] **`docs/DECISIONS.md`:** linha D69, com nota nas D34 e D35 apontando para ela.
- [ ] **`docs/ARCHITECTURE.md`:** colunas novas.
- [ ] **`docs/PRD.md`:** RF07 menciona contato e contínuo.
- [ ] **Suíte completa:** `pnpm lint && pnpm tsc --noEmit`, `pnpm test:coverage`, `pnpm test:e2e`.
