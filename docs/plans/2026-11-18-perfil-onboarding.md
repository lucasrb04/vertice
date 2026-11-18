# Perfil do estudante e onboarding — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o estudante registra e edita curso, interesses e as listas "Já sei" × "Quero aprender", num
onboarding de 3 passos pulável e numa página `/perfil`; os alertas passam a exigir opção explícita.

**Architecture:** schema Zod em `src/lib/validation/profile.ts`, serviço `src/lib/profile/service.ts`
(lê, grava numa transação, pula) que reaproveita a resolução de tags extraída de
`src/lib/tags/service.ts`, actions finas em `src/actions/profile.actions.ts` e componentes em
`src/components/profile/` compartilhados pelas duas páginas.

**Tech Stack:** Next.js App Router, Drizzle + Postgres, Zod 4, Better-Auth, Vitest, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-11-18-perfil-onboarding-design.md`

## Global Constraints

- Limites: período 1–12; nível 1 (Básico), 2 (Intermediário), 3 (Avançado); até 10 tags por lista; links só `https://`, até 255.
- Todo campo do perfil é opcional; caixa dos alertas começa desmarcada; o id do usuário vem só da sessão.
- Tags do perfil não alteram `tags.usage_count`.
- Textos em pt-BR, identidade Ipê (`docs/DESIGN_SYSTEM.md`): tokens semânticos, `<Shell>`, sem rótulo pequeno acima de título.
- Não atualizar dependências (o autor faz no fim do roadmap).
- Comandos: `pnpm test:unit`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm lint && pnpm tsc --noEmit`.

## Review Focus

1. **Onboarding apaga links da candidatura:** o onboarding não mostra os links, mas grava o perfil inteiro; o cliente reenvia os links do `initial` (`toInput()` sempre completo). Teste na Task 5 (e2e: link gravado pela candidatura continua em `/perfil` depois do onboarding).
2. **Mesma tag por id e por nome na mesma lista** (`{id}` de "Python" e `{name: "python"}`): o schema não percebe; o serviço deduplica depois de resolver, sem erro de índice único. Teste na Task 3.
3. **Tag nos dois grupos "Já sei" e "Quero aprender"** é permitida e grava duas linhas. Teste na Task 3.
4. **Usuário sem linha em `student_profiles`** abre `/perfil` e `/onboarding` (formulário vazio) e "Pular" cria a linha. Testes nas Tasks 3 e 6.
5. **`next` malicioso no onboarding** (`/onboarding?next=//evil.com`): passa por `safeNextPath` e cai em `/painel`. Teste na Task 6.

---

### Task 1: Alertas desligados por padrão (migration)

**Files:**
- Modify: `src/db/schema/users.ts` (`emailAlertsEnabled` → `.default(false)`)
- Create: `drizzle/0010_*.sql` (gerada) + linha `UPDATE` acrescentada à mão
- Test: `tests/integration/profile-migration.test.ts`

**Interfaces:**
- Produces: `student_profiles.email_alerts_enabled` default `false`; linhas antigas `false`.

- [ ] **Step 1: Write the failing test** `profile-migration.test.ts` (com `resetDb` no `beforeEach`):
  - `"linha nova nasce com alertas desligados"`: insere `student_profiles` só com `userId` → `emailAlertsEnabled === false`.
  - `"reaplicar a migration desliga os alertas de quem não optou"`: insere linha com `emailAlertsEnabled: true`, lê o arquivo da migration nova (procurar no `drizzle/meta/_journal.json` a entrada de índice 10), executa cada trecho separado por `--> statement-breakpoint` com `db.execute(sql.raw(...))` e espera `false`.
  - `"candidatura cria o perfil com alertas desligados"`: `applyToOpportunity` num processo aberto (fixtures `mkProject`/`mkOpportunity`/`mkCourse`, como em `applications.test.ts`) → perfil com `emailAlertsEnabled === false`.
- [ ] **Step 2:** `pnpm vitest run tests/integration/profile-migration.test.ts` → FAIL (default `true`, arquivo inexistente).
- [ ] **Step 3:** mudar o default no schema; `pnpm drizzle-kit generate --name alertas_opt_in`; acrescentar ao SQL gerado
  `--> statement-breakpoint\nUPDATE "student_profiles" SET "email_alerts_enabled" = false;` (idempotente). Aplicar no banco de teste como as outras suítes fazem (o global setup migra).
- [ ] **Step 4:** teste da Step 2 → PASS; `tests/integration/db-migrate.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(perfil): alertas por e-mail só com opção explícita`

### Task 2: Schema Zod do perfil

**Files:**
- Create: `src/lib/validation/profile.ts`
- Test: `tests/unit/profile-validation.test.ts`

**Interfaces:**
- Consumes: `tagRefSchema`, `TagRef` (`src/lib/validation/opportunity.ts`), `PROJECT_CATEGORIES` (`validation/project.ts`), `optionalHttpsUrl` (`validation/common.ts`), `normalizeTagSlug` (`src/lib/search/tags`).
- Produces:
  - `PROFILE_TAGS_MAX = 10`, `PROFICIENCY_LEVELS = [1, 2, 3] as const`, `PROFICIENCY_LABELS: Record<1|2|3, string>` = Básico / Intermediário / Avançado.
  - `profileSchema` com `courseId` (uuid, `nullish` → `null`, erro "Escolha o seu curso."), `currentSemester` (int 1–12, `nullish` → `null`), `preferredCategories` (array de `PROJECT_CATEGORIES`, sem repetição, default `[]`), `prefersPaidScholarship` (boolean, default `false`), `interests` e `wantToLearn` (`TagRef[]`, máx. 10, default `[]`), `knownSkills` (`{ tag: TagRef; level: 1|2|3 }[]`, máx. 10, default `[]`), `emailAlertsEnabled` (boolean, default `false`), `githubUrl`/`linkedinUrl`/`lattesUrl`/`portfolioUrl` (`optionalHttpsUrl(255)`).
  - Repetição na mesma lista (mesmo `id` ou mesmo `normalizeTagSlug(name)`) é erro "Tag repetida." no campo da lista.
  - `type ProfileInput = z.input<typeof profileSchema>`, `type ProfileData = z.output<typeof profileSchema>`.

- [ ] **Step 1: Write the failing test** com casos: `{}` é válido e vira listas vazias, `null`s e `false`s; período 0 e 13 recusados; nível 0 e 4 recusados; 11 interesses recusados ("No máximo 10 tags"); categoria `"FOO"` recusada; `http://github.com/x` recusado com `HTTPS_ONLY`; `[{id: X}, {id: X}]` e `[{name: "Python"}, {name: " python "}]` recusados com "Tag repetida."; a mesma tag em `knownSkills` e `wantToLearn` é aceita.
- [ ] **Step 2:** `pnpm vitest run tests/unit/profile-validation.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** implementar `src/lib/validation/profile.ts` (só depende de Zod e dos módulos acima, para rodar no navegador).
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(perfil): schema de validação do perfil`

### Task 3: Serviço do perfil (com resolução de tags compartilhada)

**Files:**
- Modify: `src/lib/tags/service.ts` (extrair a resolução; `syncOpportunityTags` passa a usá-la; nova `listAreaTags`)
- Create: `src/lib/profile/service.ts`
- Test: `tests/integration/profile-service.test.ts`; `tests/integration/tags-service.test.ts` sem mudanças, continua verde

**Interfaces:**
- Consumes: `profileSchema`, `ProfileInput` (Task 2); `AuthUser`; `fromZodError`, `ValidationError`; `Tx`.
- Produces, em `src/lib/tags/service.ts`:
  - `resolveTagRefs(tx: Tx, ctx: { institutionId: string; userId: string }, refs: TagRef[]): Promise<string[]>` — ids na mesma ordem de `refs` (passos 1–3 atuais: id da instituição ou `NotFoundError`, slug, alias, criação com `tagCreationLimiter`).
  - `listAreaTags(institutionId: string, limit = 12): Promise<Array<{ id: string; name: string }>>` — tags `category = 'AREA'` e `isVerified`, por nome.
- Produces, em `src/lib/profile/service.ts`:
  - `type ProfileTag = { id: string; name: string }`
  - `type ProfileView = { courseId: string | null; currentSemester: number | null; preferredCategories: ProjectCategory[]; prefersPaidScholarship: boolean; emailAlertsEnabled: boolean; githubUrl: string | null; linkedinUrl: string | null; lattesUrl: string | null; portfolioUrl: string | null; onboardingCompleted: boolean; interests: ProfileTag[]; knownSkills: Array<ProfileTag & { level: 1 | 2 | 3 }>; wantToLearn: ProfileTag[] }`
  - `getProfile(user: AuthUser): Promise<ProfileView>` — sem linha: valores vazios, `onboardingCompleted: false`.
  - `saveProfile(user: AuthUser, input: ProfileInput, opts?: { now?: Date }): Promise<void>` — valida (`fromZodError`), confere o curso na instituição (senão erro de campo `courseId` "Escolha o seu curso."), e numa transação: resolve as três listas, deduplica ids por lista (em `knownSkills` fica o nível do primeiro), upsert de `student_profiles` com todos os campos + `onboardingCompleted: true` + `updatedAt`, `DELETE` + `INSERT` em `student_tags` do usuário. Não toca em `usage_count`.
  - `skipOnboarding(user: AuthUser): Promise<void>` — upsert só de `onboardingCompleted: true`.

- [ ] **Step 1:** extrair `resolveTagRefs` e fazer `syncOpportunityTags` usá-la; `pnpm vitest run tests/integration/tags-service.test.ts` → PASS sem mudar o teste.
- [ ] **Step 2: Write the failing test** `profile-service.test.ts`:
  - `"grava e relê o perfil completo"` (curso, período, categorias, bolsa, alertas, um link, 1 interesse, 1 "já sei" com nível 3, 1 "quero aprender") → `getProfile` devolve tudo, com nomes das tags e `onboardingCompleted: true`.
  - `"editar troca as listas"`: tag sai de `interests` e entra em `wantToLearn`; a antiga some.
  - `"a mesma tag em Já sei e Quero aprender grava as duas"`.
  - `"id e nome da mesma tag na mesma lista viram uma linha"` (`{id}` de "Python" + `{name: "python"}`).
  - `"cria tag nova digitada"` (nome inexistente vira tag `TOPIC` não verificada).
  - `"não altera usage_count"` (tag com `usageCount: 5` continua 5).
  - `"curso de outra instituição é erro de campo"` (`ValidationError` com `courseId`); `"tag de outra instituição é recusada"` (`NotFoundError`).
  - `"cada usuário só vê e altera o próprio perfil"`: A e B salvam perfis diferentes; `getProfile(A)` não traz nada de B e vice-versa.
  - `"usuário sem linha recebe perfil vazio"`; `"pular cria a linha e marca onboarding sem apagar dados"` (com perfil salvo antes, os dados continuam).
  - `"listAreaTags traz só AREA verificadas"`.
- [ ] **Step 3:** → FAIL (módulo inexistente).
- [ ] **Step 4:** implementar `listAreaTags` e `src/lib/profile/service.ts`.
- [ ] **Step 5:** `pnpm vitest run tests/integration/profile-service.test.ts tests/integration/tags-service.test.ts` → PASS.
- [ ] **Step 6: Commit** `feat(perfil): serviço do perfil e resolução de tags compartilhada`

### Task 4: Actions e página `/perfil`

**Files:**
- Create: `src/actions/profile.actions.ts`, `src/components/profile/profile-fields.tsx`, `src/components/profile/skill-list.tsx`, `src/components/profile/profile-form.tsx`, `src/app/(student)/perfil/page.tsx`
- Modify: `src/components/layout/user-menu-items.ts` (item `{ href: "/perfil", label: "Meu perfil" }` depois de "Painel"), `tests/unit/user-menu.test.tsx`
- Test: `e2e/onboarding.spec.ts` (casos de `/perfil`)

**Interfaces:**
- Consumes: Tasks 2–3; `runAction`, `ActionResult`; `requireAuth`, `requireAuthPage`; `TagCombobox`; `Field`, `FormMessage`, `errorsFor`, `withoutFieldError`; `listCourses`; `CATEGORY_LABELS`.
- Produces:
  - `saveProfileAction(input: unknown): Promise<ActionResult<null>>` (revalida `/perfil` e `/painel`) e `skipOnboardingAction(): Promise<ActionResult<null>>`.
  - `useProfileDraft(initial: ProfileView)` em `profile-fields.tsx`: estado do rascunho + `toInput(): ProfileInput` (sempre com **todos** os campos, links inclusive) + erros por campo.
  - Seções exportadas, cada uma recebendo o rascunho: `AcademicFields` (curso, período, categorias em caixas), `InterestFields` (combobox + sugestões `AREA` como botões "+ Nome" e radio de bolsa "Indiferente" / "Priorizo bolsa remunerada"), `SkillFields` (combobox "Já sei" com `SkillList` de selects de nível por tag, combobox "Quero aprender"), `AlertsField` (caixa "Quero receber por e-mail processos novos compatíveis com meu perfil", desmarcada), `LinkFields` (quatro links).
  - `ProfileForm({ initial, courses, areaTags })`: todas as seções, botão "Salvar perfil", mensagem `role="status"` "Perfil salvo." no sucesso.
  - Página `/perfil`: `requireAuthPage("/perfil")`, `metadata = { title: "Meu perfil · Vértice", robots: { index: false } }`, `dynamic = "force-dynamic"`, título "Meu perfil" e `<Shell className="mt-8 max-w-[760px]">`.

- [ ] **Step 1: Write the failing test** em `e2e/onboarding.spec.ts`:
  - `"sem sessão, /perfil e /onboarding levam ao login"` → URL `/entrar?next=%2Fperfil` e `/entrar?next=%2Fonboarding`.
  - `"edita o perfil e os dados voltam ao recarregar"`: escolhe curso, período 4, categoria "Extensão", "Priorizo bolsa remunerada", adiciona interesse, "já sei" com nível Avançado, "quero aprender", marca alertas, salva, vê "Perfil salvo.", recarrega e confere cada valor.
  - `"o menu da conta leva a Meu perfil"`.
  - `"/perfil passa no axe e sem rolagem horizontal a 640 px"` (`expectNoAxeViolations`; `scrollWidth <= clientWidth`).
  - Atualizar `tests/unit/user-menu.test.tsx` com o item novo.
- [ ] **Step 2:** `pnpm test:e2e e2e/onboarding.spec.ts` e `pnpm vitest run tests/unit/user-menu.test.tsx` → FAIL.
- [ ] **Step 3:** implementar actions, componentes, página e item do menu. Validar no cliente com `profileSchema` antes de chamar a action (padrão do `apply-form.tsx`); erros do servidor voltam por campo.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(perfil): página Meu perfil`

### Task 5: Onboarding, primeiro login e cartão do painel

**Files:**
- Create: `src/components/profile/onboarding-wizard.tsx`, `src/app/(student)/onboarding/page.tsx`
- Modify: `src/components/layout/sign-in-button.tsx` (`newUserCallbackURL`), `src/lib/auth/next-path.ts` (helper), `src/app/(student)/painel/page.tsx` (cartão)
- Test: `tests/unit/next-path.test.ts`, `e2e/onboarding.spec.ts`

**Interfaces:**
- Consumes: Task 4 (`useProfileDraft`, seções, actions); `safeNextPath`; `getProfile`.
- Produces:
  - `onboardingPath(next: string): string` em `next-path.ts` → `/onboarding?next=${encodeURIComponent(next)}`; `SignInButton` passa `newUserCallbackURL: onboardingPath(next)`.
  - `OnboardingWizard({ initial, courses, areaTags, next })`: 3 passos com indicador (`aria-current="step"`, como o `StepIndicator` do `publish-wizard.tsx`): 1 "Seus estudos" (`AcademicFields`), 2 "Interesses e bolsa" (`InterestFields`), 3 "Já sei e quero aprender" (`SkillFields` + `AlertsField`). Botões "Continuar" / "Voltar" / "Concluir"; "Pular por enquanto" em todos os passos chama `skipOnboardingAction` e navega para `next`. "Concluir" chama `saveProfileAction(toInput())` (links reenviados do `initial`) e navega para `next`. Ao trocar de passo, o foco vai para o título do passo.
  - Página `/onboarding`: `requireAuthPage("/onboarding")`, `next = safeNextPath(searchParams.next)`, título "Monte seu perfil", frase "Leva menos de um minuto. Se você só vai publicar processos, pode pular.", `robots: { index: false }`.
  - Painel: com `!profile.onboardingCompleted`, cartão "Monte seu perfil" com texto curto e botão-link "Montar perfil" para `/onboarding`; senão nada novo.

- [ ] **Step 1: Write the failing test:**
  - `next-path.test.ts`: `onboardingPath("/processo/x/candidatar")` → `"/onboarding?next=%2Fprocesso%2Fx%2Fcandidatar"`.
  - E2E `"faz o onboarding nos 3 passos e vê os dados em /perfil"`: login de usuário novo, `/painel` mostra "Monte seu perfil", segue pelos passos, conclui, chega ao `/painel` sem o cartão, e `/perfil` mostra o que foi escolhido.
  - E2E `"pular leva ao next e tira o cartão do painel"`: `/onboarding?next=/minhas-candidaturas` → "Pular por enquanto" → URL `/minhas-candidaturas`; `/painel` sem "Monte seu perfil".
  - E2E `"next externo cai no painel"`: `/onboarding?next=//evil.com` → pular → `/painel`.
  - E2E `"onboarding mantém o link gravado pela candidatura"`: insere candidatura via UI com link `https://github.com/aluno`, faz o onboarding, `/perfil` ainda mostra o link.
  - E2E `"candidatura vem com curso e período do perfil"`: salva perfil com curso e período 5 em `/perfil`, abre `/processo/<slug>/candidatar` e confere os dois campos preenchidos.
  - E2E `"/onboarding passa no axe e sem rolagem horizontal a 640 px"` (nos 3 passos).
- [ ] **Step 2:** → FAIL.
- [ ] **Step 3:** implementar helper, botão, wizard, página e cartão.
- [ ] **Step 4:** `pnpm vitest run tests/unit/next-path.test.ts && pnpm test:e2e e2e/onboarding.spec.ts` → PASS; rodar também `e2e/painel*`/`entrada.spec.ts`/`acessibilidade-axe.spec.ts`/`zoom-200.spec.ts` (o painel ganhou um cartão).
- [ ] **Step 5: Commit** `feat(perfil): onboarding em 3 passos e convite no painel`

### Task 6: Documentação e fechamento

**Files:**
- Modify: `docs/PRD.md` (RF02: o que entrou e o que ficou para depois; opt-in dos alertas), `docs/DECISIONS.md` (D56: alertas opt-in com migration; D57: onboarding pelo `newUserCallbackURL` + cartão no painel, pular marca concluído; D58: escopo do perfil e tags do perfil fora do `usage_count`), `docs/plans/2026-11-17-roadmap-requisitos-tcc.md` (tabela, próximo número livre D59, registro da 4.6)

- [ ] **Step 1:** escrever as três decisões e o PRD.
- [ ] **Step 2:** verificação completa: `pnpm lint && pnpm tsc --noEmit && pnpm test:unit && pnpm test:integration && pnpm test:e2e`; anotar arquivos/testes de cada suíte no "Registro para a 4.6".
- [ ] **Step 3: Commit** `docs: D56–D58 (perfil e onboarding)`
