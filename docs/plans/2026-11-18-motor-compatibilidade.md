# Motor de compatibilidade — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** selo "NN% compatível" com até 3 motivos, ordenação "Maior compatibilidade" e snapshot na
candidatura, por regras explícitas (ARCHITECTURE §5).

**Architecture:** motor puro em `src/lib/matching/engine.ts`; carregador em lote em
`src/lib/matching/load.ts`; `searchOpportunities` recebe o aluno opcional e anexa `match` aos cards (e
ordena por score no modo `match`); `applyToOpportunity` grava o snapshot; componente `MatchBadge` no card
e na página do processo.

**Tech Stack:** Drizzle + Postgres, Next.js App Router, Vitest, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-11-18-motor-compatibilidade-design.md`

## Global Constraints

- Pesos e constantes exatamente como na spec (0.35/0.45/0.20; 0.7/0.3; 0.25/0.20; ρ 0.7/0.9/1.0; Φ 1.0/0.45; bolsa 0.25; cat 1.0/0.5; faixas 80/50).
- Sem IA, sem I/O no motor, sem cache persistente (D13). Teto da ordenação: 500 candidatos.
- Textos dos motivos exatamente como na spec; no máximo 3, avisos primeiro.
- Visitante e usuário sem perfil: nada muda na vitrine (D40).
- Tokens da D51, sem token novo; sem emoji; `tabular-nums` nos números.
- Não atualizar dependências.

## Review Focus

1. **Paginação no modo `match`:** página 2 não repete nem pula itens da página 1. Teste na Task 4.
2. **`sort=match` na URL sem perfil** (link compartilhado): cai no padrão, sem erro. Teste na Task 4.
3. **Vaga sem nenhuma tag** e perfil com tags: score só de contexto, sem motivo vazio ("Desenvolve , que…"). Teste na Task 1.
4. **Tag repetida em "já sei" e "quero aprender"** conta em `I` uma vez só (conjunto). Teste na Task 1.
5. **Sessão inválida ou banida na vitrine:** a página continua como visitante, sem erro 500. Teste na Task 5 (e2e não cobre ban; a função que lê o aluno trata `UnauthorizedError` como visitante — teste de integração na Task 2).

---

### Task 1: Motor puro

**Files:** Create `src/lib/matching/engine.ts`; Test `tests/unit/matching-engine.test.ts`

**Interfaces — Produces:**
- `type MatchTag = { id: string; name: string }`
- `type MatchStudent = { courseId: string | null; preferredCategories: ProjectCategory[]; prefersPaidScholarship: boolean; interests: MatchTag[]; knownSkills: Array<MatchTag & { level: ProficiencyLevel }>; wantToLearn: MatchTag[] }`
- `type MatchOpportunity = { category: ProjectCategory; scholarshipType: ScholarshipType; targetCourseIds: string[]; themes: MatchTag[]; desiredSkills: MatchTag[]; developedSkills: MatchTag[] }`
- `interface MatchResult { score: number; tier: "HIGH" | "MEDIUM" | "LOW"; reasons: { type: "POSITIVE" | "WARNING"; text: string }[] }`
- `calculateOpportunityMatch(student, opportunity): MatchResult`, `hasMatchProfile(student): boolean`, `MAX_REASONS = 3`.

- [ ] **Step 1: Write the failing test** com valores à mão (exemplos; o arquivo cobre todos os itens da spec §Testes):
  - tudo casando (tema, D, R com nível 3, categoria, bolsa paga, curso na lista) → `score 100`, `HIGH`.
  - só tema 1 de 2 temas, `I` com 3 tags e união 4: `S_tema = 0.7·0.5 + 0.3·0.25 = 0.425`; sem D/R → S_hab 0; ctx 0.75 → `round((0.35·0.425 + 0.15)·100) = 30`.
  - sem `DESIRED_SKILL`: L∩D = 1 de 2 → `S_hab = 0.5` → contribuição `0.45·0.5`.
  - com R de 2 e K∩R = 1 tag nível 1 → `S_tech = 0.35`; nível 2 → 0.45; nível 3 → 0.5.
  - curso fora da lista: score = round(0.45 · bruto·100) e primeiro motivo é o `WARNING` de cursos (c).
  - sem curso e vaga restrita: Φ 1.0 e `WARNING` "Aberto só a alguns cursos…".
  - prefere bolsa e vaga `VOLUNTARY`: bolsa 0.25 e `WARNING` da bolsa; `BOTH` não penaliza.
  - bordas: bruto que dá 79.5 → 80 `HIGH`; 49 → `LOW`; 50 → `MEDIUM`.
  - 5 motivos possíveis → só 3, avisos primeiro.
  - nomes: "Desenvolve Python, que você quer aprender."; "Desenvolve C e Python, …"; três → "C, Python e mais 1".
  - vaga sem tags: nenhum motivo de tag; tag em K e L conta uma vez em `I`; embaralhar listas não muda o resultado.
  - `hasMatchProfile`: falso sem tags, verdadeiro com uma.
- [ ] **Step 2:** `pnpm vitest run tests/unit/matching-engine.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(match): motor de compatibilidade`

### Task 2: Carregador

**Files:** Create `src/lib/matching/load.ts`; Test `tests/integration/matching.test.ts` (parte do carregador)

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `loadMatchStudent(userId: string, executor?: Db | Tx): Promise<MatchStudent | null>` — `null` sem tags.
  - `loadMatchOpportunities(opportunityIds: string[], executor?: Db | Tx): Promise<Map<string, MatchOpportunity>>`.
  - `getViewerMatchStudent(): Promise<MatchStudent | null>` — lê a sessão (`getSessionUser` + `resolveActiveUser`); sem sessão, banido ou erro de sessão → `null`.

- [ ] **Step 1: Write the failing test:** aluno sem linha ou sem tags → `null`; com tags → listas separadas por relação, nível de "já sei", curso, categorias e bolsa; vagas em lote → categoria do projeto, bolsa, cursos e as três listas de tags; ids vazios → mapa vazio.
- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(match): carregador das entradas do motor`

### Task 3: Snapshot na candidatura

**Files:** Modify `src/lib/applications/service.ts`; Test `tests/integration/matching.test.ts` (snapshot)

- [ ] **Step 1: Write the failing test:** aluno com perfil (tags que casam com a vaga) se candidata → `matchScoreSnapshot` igual a `calculateOpportunityMatch(...)` com o curso informado na candidatura; aluno sem tags → `null`.
- [ ] **Step 2:** → FAIL. **Step 3:** depois do upsert do perfil, dentro da transação: `loadMatchStudent(user.id, tx)` e `loadMatchOpportunities([opp.id], tx)`; com aluno, `update applications set match_score_snapshot`. (Ou calcular antes do insert e passar no `values`, com o curso novo sobreposto ao perfil.)
- [ ] **Step 4:** → PASS; `tests/integration/applications.test.ts` continua verde (o teste antigo espera `null` sem perfil).
- [ ] **Step 5: Commit** `feat(match): candidatura grava o snapshot`

### Task 4: Vitrine — selo nos cards e ordenação

**Files:** Modify `src/lib/public/search-params.ts` (`"match"` em `VITRINE_SORTS`), `src/lib/public/queries.ts`; Test `tests/integration/matching.test.ts` (vitrine), `tests/unit/vitrine-params.test.ts`

**Interfaces:**
- `PublicCard` ganha `match: MatchResult | null` (só para processo aberto e aluno com perfil).
- `searchOpportunities(institutionId, params, now?, opts?: { student?: MatchStudent | null })`.
- `MATCH_SORT_MAX = 500`.

- [ ] **Step 1: Write the failing test:**
  - `parseVitrineParams({ sort: "match" }).sort === "match"`.
  - com aluno: `match` preenchido nos abertos e `null` nos encerrados; sem aluno: todos `null`.
  - `sort: "match"` com aluno: três vagas com scores diferentes vêm em ordem decrescente; encerrada vai depois das abertas mesmo com score maior.
  - paginação: 14 vagas, página 1 (12) + página 2 (2) = todas, sem repetir, em ordem de score.
  - busca + `match`: só os resultados da busca, ordenados por score.
  - `sort: "match"` sem aluno → mesma ordem do padrão (`recent`).
- [ ] **Step 2:** → FAIL. **Step 3:** implementar (ids candidatos com `openRank` + recência, `limit MATCH_SORT_MAX`; carregar, pontuar, ordenar por aberto/score/recência; fatiar a página; `fetchCards` com `inArray` nos ids da página e reordenar em memória; em todos os modos, com aluno, `loadMatchOpportunities` dos abertos da página e anexar).
- [ ] **Step 4:** → PASS; `public-queries.test.ts` e `search-*.test.ts` verdes.
- [ ] **Step 5: Commit** `feat(match): ordenação por compatibilidade na vitrine`

### Task 5: Interface

**Files:** Create `src/components/vitrine/match-badge.tsx`; Modify `src/components/vitrine/opportunity-card.tsx`, `src/app/(public)/page.tsx`, `src/app/(public)/processo/[slug]/page.tsx`; Test `e2e/compatibilidade.spec.ts`

**Interfaces:**
- `MatchBadge({ match }: { match: MatchResult })` — pílula com `Target` + "NN% compatível" (cores da spec §5).
- `MatchReasons({ reasons })` — `<ul aria-label="Por que é compatível">` com `Check` (positivo) ou `TriangleAlert` (aviso, `text-urgent-ink`).
- Home: `getViewerMatchStudent()`; `"match"` no select ("Maior compatibilidade", resumo "mais compatíveis primeiro") só com aluno.
- Processo: no `aside`, cartão "Compatibilidade com seu perfil" (aberto e com perfil) ou convite "Monte seu perfil para ver a compatibilidade" com link "Montar perfil" para `/perfil` (logado sem perfil; processo aberto).

- [ ] **Step 1: Write the failing test** `e2e/compatibilidade.spec.ts` (helpers novos em `e2e/helpers.ts`: `tagProcess(opportunityId, tagName, relation)` e `saveProfileDirect(email, …)` via banco, ou passar por `/perfil`):
  - com perfil que casa com a vaga A e não com a B: card de A mostra "100% compatível"/HIGH e o motivo "Desenvolve …, que você quer aprender."; "Maior compatibilidade" existe e, escolhida, põe A antes de B (a, b).
  - vaga restrita a outro curso: o aviso "Voltado a outros cursos…" aparece no card (c).
  - logado sem perfil e visitante: nenhum "compatível" e sem a opção (b); página do processo do logado sem perfil mostra o convite.
  - página do processo com perfil mostra o cartão com o percentual.
  - axe sem violações e sem rolagem a 640 px na vitrine com selos.
- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** → PASS; rodar também `home`, `processos`, `busca-inteligente`, `paginas-publicas`, `acessibilidade-axe`, `zoom-200`.
- [ ] **Step 5: Commit** `feat(match): selo, motivos e ordenação na interface`

### Task 6: Documentação e fechamento

- [ ] PRD (RF01 ordenação, RF03 o que foi implementado), DECISIONS (D59 motivos e perfil mínimo; D60 selo e cores no lugar da D25; D61 ordenação com teto de 500 e busca), roadmap (tabela, próximo número livre D62, registro da 4.6), ARCHITECTURE §5 (nota do caso sem curso).
- [ ] Verificação completa: `pnpm lint && pnpm tsc --noEmit && pnpm test:unit && pnpm test:integration && pnpm test:e2e`.
- [ ] **Commit** `docs: D59–D61 (motor de compatibilidade)`
