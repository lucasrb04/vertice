# Alertas por e-mail — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** e-mail de hora em hora para quem optou pelos alertas, com os processos novos de compatibilidade ≥ 80,
sem repetição, com descadastro em um clique e sem login.

**Architecture:** serviço `sendOpportunityAlerts` em `src/lib/alerts/service.ts` (seleção, reserva em
`opportunity_alert_deliveries`, envio); entrada `src/jobs/send-alerts.ts` chamada pelo cron da VM na imagem
`migrate`; token HMAC sem estado em `src/lib/email/unsubscribe-token.ts`; página `/descadastro` e rota
`POST /api/descadastro` para o one-click do RFC 8058.

**Tech Stack:** Drizzle + Postgres, Next.js App Router, React Email + Resend, Vitest, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-11-18-alertas-email-design.md`

## Global Constraints

- Limiar: `score >= 80` (D12). Janela: processos com `created_at` nas últimas **72 h**.
- Limites: **5** processos por e-mail; **10** processos alertados por pessoa em 24 h; **50** e-mails de alerta em 24 h no total (ajustado na revisão: antes era por execução).
- Token: `base64url(userId) + "." + base64url(HMAC-SHA256(key, "unsubscribe:v1:" + userId))`, chave
  `HKDF-SHA256(BETTER_AUTH_SECRET, salt vazio, info "vertice-unsubscribe-v1", 32 bytes)`; sem expiração;
  comparação em tempo constante.
- Cabeçalhos: `List-Unsubscribe: <{APP_URL}/api/descadastro?token=…>` e
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.
- Logs do script e do serviço: só contagens, nunca e-mail, nome ou id (mesma regra de `send.ts`).
- O script não importa nada que puxe `next/headers` ou o Better-Auth (roda com `tsx` na imagem `migrate`).
- Textos de UI como na spec; tokens da D51, `<Shell>`, sem token novo. Não atualizar dependências.

## Review Focus

1. **Duas execuções ao mesmo tempo** (cron atrasado + execução manual): ninguém recebe o mesmo processo duas vezes. Teste na Task 3 (`Promise.all` de duas execuções).
2. **Provedor fora do ar** (`sendEmail` devolve `false`): a reserva é desfeita e a próxima execução envia. Teste na Task 3.
3. **Perfil sem tags** com alertas ligados: não recebe nada nem quebra a execução (D59). Teste na Task 3.
4. **Token com `userId` de usuário apagado** ou com UUID malformado: a rota responde sem erro 500 e não mexe em ninguém. Testes nas Tasks 1 e 4.
5. **Processo pausado ou com prazo vencido entre a publicação e a execução**: não alerta. Teste na Task 3.

---

### Task 1: Token de descadastro, cabeçalhos no envio e `disableEmailAlerts`

**Files:**
- Create: `src/lib/email/unsubscribe-token.ts`, `tests/unit/unsubscribe-token.test.ts`
- Modify: `src/lib/email/send.ts` (`EmailInput.headers?`, repassado em `sendEmail` e `sendEmailBatch`), `tests/unit/email.test.ts`, `src/lib/profile/service.ts`, `tests/integration/profile-service.test.ts`

**Interfaces:**
- Produces: `createUnsubscribeToken(userId: string, secret?: string): string`;
  `verifyUnsubscribeToken(token: string | null | undefined, secret?: string): string | null` (devolve o userId; `secret` padrão `getEnv().BETTER_AUTH_SECRET`);
  `unsubscribeUrls(userId: string, appUrl?: string): { page: string; oneClick: string }`;
  `disableEmailAlerts(userId: string): Promise<boolean>` (true se havia perfil com alertas ligados).

- [ ] **Step 1: testes que falham.** `unsubscribe-token.test.ts`: o token criado verifica e devolve o mesmo id; trocar um caractere da assinatura → `null`; assinatura de outro usuário colada no id de um → `null`; outro segredo → `null`; `""`, `null`, `"abc"`, `"a.b.c"` e id não-UUID → `null`; `unsubscribeUrls` aponta para `/descadastro?token=` e `/api/descadastro?token=`. Em `email.test.ts`: `headers` chegam ao `client.emails.send`. Em `profile-service.test.ts`: `disableEmailAlerts` desliga e devolve `true`; sem perfil devolve `false` e não cria linha.
- [ ] **Step 2:** `pnpm vitest run tests/unit/unsubscribe-token.test.ts tests/unit/email.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3: implementar** com `node:crypto` (`hkdfSync`, `createHmac`, `timingSafeEqual`); valida o UUID com Zod antes de assinar/verificar. `disableEmailAlerts` faz `UPDATE … SET email_alerts_enabled = false, updated_at = now() WHERE user_id = $1 AND email_alerts_enabled RETURNING`.
- [ ] **Step 4:** os testes acima e `pnpm vitest run tests/integration/profile-service.test.ts` → PASS.
- [ ] **Step 5:** commit `feat(alertas): token de descadastro e cabeçalhos no envio`.

### Task 2: Tabela de entregas e carregadores sem sessão

**Files:**
- Create: `src/db/schema/alerts.ts`, `drizzle/0011_*.sql` (via `pnpm drizzle-kit generate --name alertas_entregas`), `src/lib/matching/inputs.ts`
- Modify: `src/db/schema/index.ts`, `src/lib/matching/load.ts` (passa a importar e reexportar de `inputs.ts`), `tests/integration/schema.test.ts`, `tests/integration/matching.test.ts`

**Interfaces:**
- Produces: tabela `opportunityAlertDeliveries` (`id uuid defaultRandom`, `userId` → users cascade, `opportunityId` → opportunities cascade, `sentAt timestamptz default now()`), índice único `opportunity_alert_deliveries_user_opp_idx (user_id, opportunity_id)` e índice `(user_id, sent_at)`;
  `loadMatchStudents(userIds: string[], executor?): Promise<Map<string, MatchStudent>>` (só quem tem perfil utilizável); `loadMatchStudent` e `loadMatchOpportunities` movidos sem mudar assinatura.

- [ ] **Step 1: testes que falham.** `schema.test.ts`: inserir o mesmo par duas vezes viola o índice único. `matching.test.ts`: `loadMatchStudents` devolve o mesmo que `loadMatchStudent` para cada id e omite quem não tem tag.
- [ ] **Step 2:** `pnpm vitest run tests/integration/schema.test.ts tests/integration/matching.test.ts` → FAIL.
- [ ] **Step 3:** schema, migration gerada, `inputs.ts` (duas consultas em lote, montagem igual à de `loadMatchStudent`), `load.ts` reexporta. Conferir que `inputs.ts` não importa `@/lib/auth/*`.
- [ ] **Step 4:** testes acima → PASS; `pnpm tsc --noEmit` limpo.
- [ ] **Step 5:** commit `feat(alertas): tabela de entregas e carregador de perfis em lote`.

### Task 3: Serviço de alertas e template

**Files:**
- Create: `src/lib/alerts/service.ts`, `src/lib/email/templates/new-opportunity-alert.tsx`, `tests/integration/alerts-service.test.ts`

**Interfaces:**
- Consumes: Tasks 1 e 2; `openOpportunitySql`, `publicOpportunitySql`, `calculateOpportunityMatch`, `sendEmail`.
- Produces: `sendOpportunityAlerts(opts?: { now?: Date }): Promise<AlertRunResult>` com
  `AlertRunResult = { candidates: number; emails: number; opportunities: number; failed: number }`;
  constantes exportadas `ALERT_MIN_SCORE = 80`, `ALERT_WINDOW_HOURS = 72`, `ALERT_MAX_PER_EMAIL = 5`,
  `ALERT_MAX_PER_DAY = 10`, `ALERT_MAX_EMAILS_PER_RUN = 50`.

Algoritmo: (1) processos abertos, públicos e criados na janela, de todas as instituições; nenhum → retorno vazio.
(2) destinatários: perfis com alertas ligados, não banidos, das instituições desses processos; `loadMatchStudents`.
(3) exclusões em lote: membros do projeto, candidaturas, entregas existentes do par, contagem de entregas nas
últimas 24 h por pessoa. (4) por pessoa (ordem estável por id): pares com score ≥ 80 da mesma instituição,
ordenados por score desc e prazo asc, cortados em `min(5, 10 − enviados24h)`. (5) até 50 pessoas: reserva os pares
(`onConflictDoNothing().returning()`), envia um e-mail com o que reservou e, se `sendEmail` devolver `false`, apaga
essas reservas e conta em `failed`.

- [ ] **Step 1: testes que falham** (`vi.mock("@/lib/email/send")` como em `application-notify.test.ts`; perfil por `saveProfile`):
  - processo com temas {A, B} e "desenvolve" {D}, categoria preferida; aluna com interesse A, quer aprender D e já sabe C → score 80 (conferido com `calculateOpportunityMatch`) recebe; outra igual que também já sabe E → 79, não recebe;
  - mesmo perfil de 80 sem `emailAlertsEnabled` não recebe; banido, membro do projeto, candidato e usuário de outra instituição não recebem; perfil sem tags com alertas ligados não recebe;
  - processo `UNDER_REVIEW`, `PAUSED`, com prazo vencido ou criado há 73 h não alerta;
  - o e-mail tem assunto `Novo processo compatível: <título>`, o HTML renderizado traz `80% compatível`, um motivo do motor, o link `/processo/<slug>` e `/descadastro?token=`; `headers` com os dois cabeçalhos da spec;
  - dois processos para a mesma pessoa → um e-mail, assunto `2 processos novos compatíveis com seu perfil`;
  - segunda execução não envia nada; duas execuções em `Promise.all` somam um e-mail só;
  - `sendEmail` → `false`: `failed = 1`, nenhuma linha de entrega; na execução seguinte envia;
  - 7 processos compatíveis → 5 no primeiro e-mail, 2 no seguinte; com 9 entregas nas últimas 24 h, só 1 processo; 51 destinatários → 50 e-mails e o 51º na execução seguinte.
- [ ] **Step 2:** `pnpm vitest run tests/integration/alerts-service.test.ts` → FAIL.
- [ ] **Step 3:** implementar serviço e template (moldura `EmailLayout`; `deadlineDate` para o prazo; rodapé com "Ajustar meu perfil" e "Desligar estes alertas").
- [ ] **Step 4:** teste → PASS.
- [ ] **Step 5:** commit `feat(alertas): serviço de alertas de processos compatíveis`.

### Task 4: Descadastro (página, Server Action e rota one-click)

**Files:**
- Create: `src/app/(public)/descadastro/page.tsx`, `src/app/(public)/descadastro/unsubscribe-form.tsx`, `src/actions/unsubscribe.actions.ts`, `src/app/api/descadastro/route.ts`, `tests/integration/unsubscribe-route.test.ts`, `e2e/descadastro.spec.ts`
- Modify: `src/components/profile/profile-fields.tsx` (dica: "Você pode desligar quando quiser, aqui no perfil ou pelo link no próprio e-mail."), `e2e/helpers.ts` (`unsubscribeTokenFor(email)`, `emailAlertsEnabled(email)`, `alerts` em `setStudentProfile`)

**Interfaces:**
- Consumes: `verifyUnsubscribeToken`, `disableEmailAlerts` (Task 1).
- Produces: `unsubscribeAction(token: string): Promise<ActionResult<null>>` (token inválido → erro de validação "Este link de descadastro não é válido.").

Página: título "Desligar alertas por e-mail"; token válido → texto explicando e botão "Desligar alertas"; depois
do clique, "Pronto: você não vai mais receber alertas de processos novos." e link "Meu perfil" (para religar);
token inválido ou ausente → "Este link de descadastro não é válido." e o mesmo link. `metadata.robots = noindex`.
Rota: `POST` com token válido → `disableEmailAlerts` e 200 (corpo vazio); inválido → 400. `GET` → 303 para
`/descadastro?token=…`.

- [ ] **Step 1: testes que falham.** Integração: `POST` válido desliga e responde 200; adulterado responde 400 e não mexe; token de usuário apagado responde 200 sem erro; `GET` redireciona com o token. E2E sem sessão: abrir `/descadastro?token=` não desliga (confere no banco); clicar "Desligar alertas" mostra a confirmação e desliga; token inválido mostra o erro; axe sem violações nos dois estados; 640 px sem rolagem horizontal.
- [ ] **Step 2:** `pnpm vitest run tests/integration/unsubscribe-route.test.ts` → FAIL.
- [ ] **Step 3:** implementar página, formulário (client, `useActionState` ou `useTransition` como os demais formulários), action e rota.
- [ ] **Step 4:** integração → PASS; `pnpm test:e2e e2e/descadastro.spec.ts` → PASS.
- [ ] **Step 5:** commit `feat(alertas): descadastro sem login e one-click`.

### Task 5: Script, imagem, cron e documentação

**Files:**
- Create: `src/jobs/send-alerts.ts`
- Modify: `package.json` (`"jobs:alerts": "tsx --env-file-if-exists=.env src/jobs/send-alerts.ts"`), `Dockerfile` (`COPY src/jobs ./src/jobs` no estágio `migrate`), `tests/unit/deploy-config.test.ts` (o estágio `migrate` copia `src/jobs` e o script existe em `package.json`), `docs/DEPLOY.md` (seção do cron), `docs/PRD.md` (RF13 implementado), `docs/DECISIONS.md` (D62–D64), roadmap (tabela, próximo D65, registro da 4.6)

- [ ] **Step 1: teste que falha** em `deploy-config.test.ts`.
- [ ] **Step 2:** `pnpm vitest run tests/unit/deploy-config.test.ts` → FAIL.
- [ ] **Step 3:** script: chama `sendOpportunityAlerts()`, imprime `[alertas] candidatos=N emails=N processos=N falhas=N`, fecha o pool do banco e sai com 1 em exceção (log sem detalhes do erro do banco). Dockerfile, `package.json`, docs.
- [ ] **Step 4:** teste → PASS; `pnpm jobs:alerts` contra o banco local roda e imprime a linha (sem `RESEND_API_KEY`, o envio é ignorado e a reserva desfeita).
- [ ] **Step 5:** commit `feat(alertas): script agendado e documentação`.

### Task 6: Verificação da rodada

- [ ] `pnpm lint && pnpm tsc --noEmit && pnpm test:unit && pnpm test:integration && pnpm test:e2e`; anotar arquivos/testes no "Registro para a 4.6".
- [ ] `docker build --target migrate -t vertice-migrate:r6 .` e `docker run --rm --network host --env-file .env vertice-migrate:r6 jobs:alerts` imprime a linha de contagem (prova que o script roda com `tsx` na imagem).
- [ ] Revisão de código e integração (`requesting-code-review`, `finishing-a-development-branch`).
