# Importação de processos divulgados por e-mail — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** o `SYSTEM_ADMIN` sobe em `/admin/importar` um CSV feito por IA a partir dos e-mails da UNIFEI, confere
a prévia e publica os processos válidos em projetos sem dono.

**Arquitetura:** o contrato mora numa fonte única (`src/lib/import/columns.ts`), da qual saem o modelo CSV, as
instruções para a IA e o mapeamento linha → entrada dos schemas do wizard. O parser e o mapeamento são puros (testes
de unidade); `src/lib/import/service.ts` resolve projetos/duplicatas no banco e grava numa transação. O arquivo
chega por um **route handler** (`POST /api/admin/importar`), não por Server Action: o `bodySizeLimit` das actions é
`100kb` (`next.config.ts`) e o arquivo pode ter 1 MB; manter esse limite baixo para o resto do site vale mais que
seguir à letra o "Server Action" da spec §3.3.

**Tech Stack:** Next.js App Router, TypeScript, Drizzle/PostgreSQL, Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-importar-processos-design.md` (D68)

## Global Constraints

- Sem dependência nova (parser CSV próprio); textos em pt-BR; tokens do Ipê e `<Shell>` (D51).
- Só `SYSTEM_ADMIN`: página com `requireSystemAdminPage("/admin/importar")`; rota com `requireSystemAdmin` e
  checagem de `Origin` igual a `src/app/api/sign-out/route.ts`; serviço com `authorizeSystemAdmin`.
- `IMPORT_MAX_BYTES = 1_000_000`, `IMPORT_MAX_ROWS = 200`.
- As linhas passam por `projectInputSchema` e `makeOpportunitySchema({ today: todayInSaoPaulo(now) })`, sem cópia
  de regras; processo importado sempre com `internalSelectionEnabled: false` e `externalUrl` obrigatório.
- Projeto importado: nenhuma linha em `project_members`; `imported_at` e `imported_by_user_id` preenchidos.
- Importação sem limite de 3 projetos/dia, sem Turnstile e sem `tagCreationLimiter`; o wizard mantém os três.
- Textos fixos (exportar de `src/lib/import/messages.ts`):
  - `UNCLAIMED_NOTICE = "Divulgado a partir de comunicado da UNIFEI. Este projeto ainda não tem responsável no Vértice."`
  - `OWNED_PROJECT = "Este projeto já tem responsável no Vértice; peça a ele para publicar o processo."`
  - `HIDDEN_PROJECT = "Projeto oculto ou arquivado."`
  - `DUPLICATE_IN_DB = "Processo já publicado no Vértice."`
  - `duplicateInFile(line) = "Repetido no arquivo (linha ${line})."`
  - `projectDiffers(line) = "Dados do projeto diferem da linha ${line}; vale a linha ${line}."`
  - `EXTERNAL_URL_REQUIRED = "processo_link_edital: Informe o link do edital (https)."`

## Review Focus

- CSV exportado pelo Excel em pt-BR: separador `;` e/ou Windows-1252. Espera-se erro de arquivo claro ("Use vírgula
  como separador." / "Salve o arquivo como CSV UTF-8."), nunca 200 linhas de erro sem sentido. → Task 1.
- Quebras de linha CRLF, linhas totalmente vazias (no meio ou no fim) e espaços em volta dos nomes do cabeçalho:
  ignorados. → Task 1.
- Grupo de projeto cuja **primeira** linha é inválida: os dados do projeto vêm da primeira linha **válida** do grupo,
  e o aviso "diferem" aponta para ela. → Task 4.
- Prazo igual a hoje é aceito (só anterior a hoje é recusado), e a data `31/02/2027` é "Data inválida.". → Task 2.
- O admin troca de arquivo entre "Conferir" e "Publicar": a publicação usa o arquivo atual, revalida e o resultado
  mostra o que realmente foi gravado; trocar o arquivo limpa a prévia antiga. → Task 5.

---

### Task 1: Parser CSV e leitura do arquivo

**Files:**
- Create: `src/lib/import/csv.ts`, `src/lib/import/read-file.ts`
- Test: `tests/unit/import-csv.test.ts`

**Interfaces:**
- Produces:
  - `parseCsv(text: string): string[][]` (RFC 4180; lança `CsvError` com mensagem em pt-BR em aspas não fechadas).
  - `type RawRow = { line: number; values: Record<string, string> }` (`line` = linha física do arquivo, cabeçalho = 1).
  - `readImportFile(text: string, opts: { bytes: number; knownColumns: readonly string[]; requiredColumns: readonly string[] }): { ok: true; rows: RawRow[] } | { ok: false; message: string }`

- [ ] **Step 1: testes que falham** em `tests/unit/import-csv.test.ts`:
  - `parseCsv` com campo entre aspas contendo vírgula, `""` escapado e quebra de linha; CRLF; BOM inicial
    removido; aspas não fechadas → `CsvError`.
  - `readImportFile`: cabeçalho fora de ordem e com espaços em volta (`" projeto_nome "`) → aceito;
    coluna desconhecida → `{ ok: false, message: "Coluna desconhecida: foo." }`; obrigatória ausente →
    `"Coluna obrigatória ausente: processo_prazo."`; cabeçalho com `;` e sem vírgula → `"Use vírgula como separador."`;
    texto com `�` → `"Salve o arquivo como CSV UTF-8."`; `bytes > 1_000_000` → `"O arquivo passa de 1 MB."`;
    201 linhas de dados → `"O arquivo passa de 200 linhas."`; linhas totalmente vazias ignoradas sem mudar o
    `line` das seguintes; linha com número de campos diferente do cabeçalho → `{ ok: false, message: "Linha 7: número de colunas diferente do cabeçalho." }`;
    arquivo só com cabeçalho → `"O arquivo não tem linhas de processos."`.
- [ ] **Step 2:** `pnpm vitest run tests/unit/import-csv.test.ts` → FAIL (módulos inexistentes).
- [ ] **Step 3:** implementar `csv.ts` (máquina de estados de um passe) e `read-file.ts`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: commit** (o branch `feat/importar-processos` já existe, com spec, plano e `docs/importacao/`):
  `git add src/lib/import tests/unit/import-csv.test.ts && git commit -m "feat(importar): parser CSV e leitura do arquivo (D68)"`

### Task 2: Contrato, mapeamento e validação das linhas

**Files:**
- Create: `src/lib/import/columns.ts`, `src/lib/import/rows.ts`, `src/lib/import/template.ts`, `src/lib/import/messages.ts`
- Test: `tests/unit/import-rows.test.ts`, `tests/unit/import-template.test.ts`

**Interfaces:**
- Consumes: `RawRow`, `readImportFile` (Task 1); `projectInputSchema`, `makeOpportunitySchema`, `ProjectInput`,
  `OpportunityInput` (`src/lib/validation/*`).
- Produces:
  - `type ImportColumn = { key: string; required: boolean; scope: "project" | "opportunity" | "origin"; field: string | null; format: string; example: string; hint: string }`
  - `IMPORT_COLUMNS: readonly ImportColumn[]` (ordem e chaves exatamente as da tabela da spec §3.2; as duas linhas
    `entrevista_inicio/fim` e as três `tags_*` viram colunas separadas); `IMPORT_MAX_BYTES`, `IMPORT_MAX_ROWS`.
  - `CATEGORY_CODES = { IC: "SCIENTIFIC_INIT", EXTENSAO: "EXTENSION", PROJETO_ESPECIAL: "SPECIAL_PROJECT", PET: "PET", EMPRESA_JUNIOR: "JUNIOR_ENTERPRISE", LABORATORIO: "LAB_GROUP", OUTRO: "OTHER" }`,
    `SCHOLARSHIP_CODES = { VOLUNTARIO: "VOLUNTARY", BOLSA: "PAID", AMBOS: "BOTH" }`.
  - `normalizeKey(text: string): string` (minúsculas, sem acento via NFD, espaços colapsados, aparado). Usada para
    nome de projeto e título de processo.
  - `type ValidRow = { line: number; projectKey: string; titleKey: string; origin: { subject: string | null; date: string | null }; project: ProjectInput; opportunity: OpportunityInput }`
  - `type InvalidRow = { line: number; projectName: string; title: string; origin: ValidRow["origin"]; errors: string[] }`
  - `validateRow(raw: RawRow, ctx: { today: string; courseIdByCode: Map<string, string> }): { ok: true; row: ValidRow } | { ok: false; row: InvalidRow }`
  - `buildTemplateCsv(): string` (cabeçalho de `IMPORT_COLUMNS` + a linha de exemplo da spec §6, com
    `projeto_email_contato = "contato-ficticio@unifei.edu.br"` e prazo/abertura escritos em `DD/MM/AAAA`).
  - `buildAiInstructions(courses: Array<{ code: string; name: string }>): string` (Markdown).

- [ ] **Step 1: testes que falham** em `tests/unit/import-rows.test.ts`:
  - linha completa mapeia para `project`/`opportunity` iguais ao que os schemas dariam para a entrada equivalente
    do wizard (`internalSelectionEnabled === false`, `customQuestion === null`);
  - datas `14/12/2026` e `2026-12-14` → `"2026-12-14"`; `31/02/2027` → erro `"processo_prazo: Data inválida."`;
    prazo = `today` aceito, véspera → `"processo_prazo: O prazo não pode ser anterior a hoje."`;
  - `SIM`/`NAO` (case-insensitive) em `processo_sem_acumulo_bolsa`; outro valor → `"processo_sem_acumulo_bolsa: Use SIM ou NAO."`;
  - `projeto_categoria = "pet"` → `PET`; `"XYZ"` → `"projeto_categoria: Valor inválido. Use IC, EXTENSAO, PROJETO_ESPECIAL, PET, EMPRESA_JUNIOR, LABORATORIO ou OUTRO."`;
    análogo para `processo_bolsa`;
  - `processo_cursos = "FIS; mat"` → ids de `FIS` e `MAT` do mapa; `"XYZ"` → `"processo_cursos: Curso desconhecido: XYZ."`;
  - `tags_tema = "Ensino; Física;;"` → `THEME: [{name:"Ensino"},{name:"Física"}]`;
  - `processo_vagas = "sete"` → `"processo_vagas: Número inválido."`; vazio → 1;
  - link vazio → `EXTERNAL_URL_REQUIRED`; `http://…` → `"processo_link_edital: Use um link começando com https://"`;
  - erros de schema saem prefixados pela coluna (`field` → `key` via `IMPORT_COLUMNS`), vários erros na mesma linha;
  - `normalizeKey("  PET  Formação ") === normalizeKey("pet formacao")`.
- [ ] **Step 2: testes que falham** em `tests/unit/import-template.test.ts`: o cabeçalho de `buildTemplateCsv()` é
  exatamente `IMPORT_COLUMNS.map(c => c.key)`; `readImportFile` + `validateRow` (com `today` antes de 14/12/2026
  e mapa com `FIS`/`MAT`) aceitam a linha do modelo; `buildAiInstructions` cita toda `key`, os sete códigos de
  categoria, os três de bolsa, os códigos de curso passados, e contém as regras "nunca invente" e
  `divulgacao@unifei.edu.br`. **Arquivos versionados:** `docs/importacao/modelo-importacao.csv` é igual a
  `buildTemplateCsv()` e `docs/importacao/instrucoes-ia.md` é igual a `buildAiInstructions(COURSES)` (com `COURSES`
  de `src/db/seed-data.ts`). Esses dois arquivos já existem (o autor os usa para montar o agente em paralelo) e são a
  referência do texto: o código os reproduz, sem mudar colunas, códigos nem regras.
- [ ] **Step 3:** `pnpm vitest run tests/unit/import-rows.test.ts tests/unit/import-template.test.ts` → FAIL.
- [ ] **Step 4:** implementar os quatro arquivos. As instruções seguem os itens da spec §3.2 ("Instruções para a
  IA") e listam cada coluna com `format`, `hint` e `example`.
- [ ] **Step 5:** mesmo comando → PASS; `pnpm tsc --noEmit` limpo.
- [ ] **Step 6: commit** `feat(importar): contrato, modelo e validação das linhas`.

### Task 3: Marcador de importado e caminhos de gravação reutilizáveis

**Files:**
- Modify: `src/db/schema/projects.ts`, `src/lib/projects/service.ts`, `src/lib/tags/service.ts`,
  `src/lib/security/audit.ts`
- Create: `drizzle/0013_importar_processos.sql` (via `pnpm drizzle-kit generate`)
- Test: `tests/integration/schema.test.ts`, `tests/integration/project-service.test.ts`, `tests/integration/tags-service.test.ts`

**Interfaces:**
- Produces:
  - `projects.importedAt` (`imported_at timestamptz`, nulo) e `projects.importedByUserId` (`imported_by_user_id uuid`
    FK `users.id`, `on delete set null`).
  - `insertProjectWithFreeSlug(tx: Tx, institutionId: string, values: ProjectInput & { importedAt?: Date; importedByUserId?: string }): Promise<{ id: string; slug: string }>`
    exportada de `src/lib/projects/service.ts`: o laço slug + savepoint que hoje está dentro de
    `createProjectWithOpportunity`, que passa a usá-la.
  - `insertOpportunity(tx, ctx: { user: AuthUser; projectId: string; skipTagRateLimit?: boolean }, input)` — o
    flag desce por `syncOpportunityTags(tx, ctx & { skipTagRateLimit?: boolean }, groups)` até
    `resolveTagRefs(tx, ctx: { institutionId; userId; skipTagRateLimit?: boolean }, refs)`, que só chama
    `tagCreationLimiter.consume` quando o flag não é `true`.
  - `AuditAction` ganha `"PROCESSES_IMPORTED" | "PROJECT_IMPORTED"`.

- [ ] **Step 1: testes que falham:** `schema.test.ts` — colunas novas existem e são nulas por padrão;
  `tags-service.test.ts` — com `tagCreationLimiter` esgotado, `resolveTagRefs(..., { skipTagRateLimit: true })`
  cria a tag e sem o flag lança `RateLimitError`; `project-service.test.ts` — os testes existentes do wizard
  continuam passando (slug com sufixo inclusive) e `insertProjectWithFreeSlug` grava `imported_at`/`imported_by_user_id`
  sem criar membro.
- [ ] **Step 2:** `pnpm vitest run --project integration tests/integration/schema.test.ts tests/integration/tags-service.test.ts tests/integration/project-service.test.ts` → FAIL.
- [ ] **Step 3:** schema + `pnpm drizzle-kit generate` (renomear para `0013_importar_processos.sql`, ajustando o
  `meta/_journal.json` como nas migrations anteriores) + refatoração.
- [ ] **Step 4:** mesmo comando → PASS; `pnpm test` inteiro verde.
- [ ] **Step 5: commit** `feat(importar): marcador de projeto importado e gravação reutilizável`.

### Task 4: Serviço de importação (prévia e publicação)

**Files:**
- Create: `src/lib/import/service.ts`
- Test: `tests/integration/import-service.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3; `authorizeSystemAdmin`, `logAudit`, `scheduleVocabularyRebuild`, `todayInSaoPaulo`.
- Produces:
  - `type ImportRowStatus = "NEW_PROJECT" | "EXISTING_PROJECT" | "DUPLICATE" | "ERROR"`
  - `type ImportRowReport = { line: number; projectName: string; title: string; deadline: string | null; origin: { subject: string | null; date: string | null }; status: ImportRowStatus; messages: string[] }`
    (`messages`: erros em `ERROR`, motivo em `DUPLICATE`, avisos `projectDiffers` nos publicáveis).
  - `type ImportReport = { rows: ImportRowReport[]; summary: { ready: number; projects: number; newProjects: number; duplicates: number; errors: number } }`
  - `type ImportFile = { name: string; text: string; bytes: number }`
  - `previewImport(admin: AuthUser, file: ImportFile, opts?: { now?: Date; ipAddress?: string | null }): Promise<{ ok: false; message: string } | { ok: true; report: ImportReport }>`
  - `publishImport(admin: AuthUser, file: ImportFile, opts?: { now?: Date; ipAddress?: string | null }): Promise<{ ok: false; message: string } | { ok: true; report: ImportReport; published: Array<{ line: number; slug: string; title: string }> }>`

**Algoritmo** (uma função `planImport(tx, admin, file, now)` usada pelos dois; a publicação a roda dentro da
transação, depois de `pg_advisory_xact_lock(hashtext('import:' || institutionId))`):
1. `readImportFile`; erro de arquivo → `{ ok: false, message }`.
2. Mapa `code → id` dos cursos da instituição; `validateRow` em cada linha.
3. Agrupar válidas por `projectKey`. Dados do projeto = primeira linha **válida** do grupo; demais com campo de
   projeto diferente ganham `projectDiffers(linhaBase)`.
4. Projetos existentes da instituição cuja `normalizeKey(name)` bate (uma consulta; comparação em memória com
   `normalizeKey`), com contagem de membros e status. Algum com membros → todas as linhas do grupo `ERROR`
   `[OWNED_PROJECT]`. Senão, o mais antigo sem membros e `ACTIVE` → `EXISTING_PROJECT`. Senão, se existe algum
   (oculto/arquivado) → `ERROR [HIDDEN_PROJECT]`. Senão → `NEW_PROJECT`.
5. Duplicatas: trio `(titleKey, externalUrl, deadline)` contra processos do projeto existente (qualquer status;
   `dayFromDeadline`) → `DUPLICATE [DUPLICATE_IN_DB]`; repetido dentro do grupo → `DUPLICATE [duplicateInFile(primeira)]`.
6. Publicação: por grupo publicável, `insertProjectWithFreeSlug` (novo, com `importedAt: now`,
   `importedByUserId: admin.id`) e `insertOpportunity(tx, { user: admin, projectId, skipTagRateLimit: true }, input)`
   por linha; `logAudit` (no `tx`) `PROJECT_IMPORTED` por projeto criado e um `PROCESSES_IMPORTED` com
   `{ fileName, summary, rows: [{ line, origin, projectId, opportunityId }] }`. Depois do commit,
   `scheduleVocabularyRebuild`.

- [ ] **Step 1: testes que falham** (`resetDb` + `runSeed` + `tagCreationLimiter.reset()` no `beforeEach`; CSV
  montado no teste a partir de `IMPORT_COLUMNS` e datas relativas a `todayInSaoPaulo()`):
  - `previewImport` com linhas válida, duplicada e com erro → `summary` e status corretos; nenhuma linha nova em
    `projects`/`opportunities`;
  - `publishImport` cria projeto sem membros com `imported_at`/`imported_by_user_id`, processo com
    `externalUrl` e `internal_selection_enabled = false`, tags, `target_course_ids` e documento de busca
    (`search_documents` tem a linha), e retorna `published` com slugs;
  - duas linhas com `projeto_nome` "PET Formação" e "pet formacao" → um projeto, dois processos;
  - grupo com 1ª linha inválida → projeto criado com os dados da 2ª;
  - anexa a projeto existente sem membros sem alterar seus campos;
  - projeto com o mesmo nome e com OWNER (`mkProject` + `addMember`) → `ERROR [OWNED_PROJECT]` e nada gravado nele,
    mesmo havendo outro homônimo sem dono;
  - homônimo sem dono `SUSPENDED` → `ERROR [HIDDEN_PROJECT]`;
  - reimportar o mesmo arquivo → `ready === 0`, tudo `DUPLICATE`; mesmo título e link com prazo diferente → publica;
    três linhas com o mesmo link e títulos diferentes → três processos;
  - 40 tags novas numa importação → publica (sem `RateLimitError`);
  - estado muda entre prévia e publicação (OWNER adicionado ao projeto no meio) → publicação recusa o grupo;
  - duas `publishImport` concorrentes do mesmo arquivo (`Promise.all`) → um processo por linha;
  - auditoria `PROCESSES_IMPORTED` e `PROJECT_IMPORTED` gravadas;
  - usuário comum → `NotFoundError` e `ADMIN_ACCESS_DENIED` auditado.
- [ ] **Step 2:** `pnpm vitest run --project integration tests/integration/import-service.test.ts` → FAIL.
- [ ] **Step 3:** implementar `service.ts`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: commit** `feat(importar): serviço de prévia e publicação`.

### Task 5: Rota, página `/admin/importar` e E2E

**Files:**
- Create: `src/app/api/admin/importar/route.ts`, `src/app/admin/importar/page.tsx`,
  `src/components/admin/import-form.tsx`, `src/components/admin/import-report.tsx`, `e2e/importar.spec.ts`
- Modify: `src/app/admin/page.tsx` (link "Importar processos"), `e2e/acessibilidade-axe.spec.ts`
- Test: `tests/integration/import-route.test.ts`, `e2e/importar.spec.ts`

**Interfaces:**
- Consumes: `previewImport`, `publishImport`, `ImportReport` (Task 4); `buildTemplateCsv`, `buildAiInstructions`,
  `IMPORT_MAX_BYTES` (Task 2); `ConfirmSubmitDialog` (`src/components/projects/confirm-submit-dialog.tsx`).
- Produces: `POST /api/admin/importar` com `multipart/form-data` `{ arquivo: File, modo: "previa" | "publicar" }`
  (Zod) → `200` com o JSON do serviço; `403` com `Origin` diferente de `NEXT_PUBLIC_APP_URL`; `401` sem sessão;
  `404` para não-admin; `413` quando `Content-Length > 1_100_000` (antes de ler o corpo) ou `arquivo.size > IMPORT_MAX_BYTES`.

- [ ] **Step 1: testes que falham:** `import-route.test.ts` chamando `POST` do módulo da rota (mesmo padrão dos
  testes de rota existentes, ex. `edital-route.test.ts`): `Origin` errado → 403; `modo` inválido → 400;
  arquivo grande → 413. `e2e/importar.spec.ts`: admin (`/api/test-auth/login`, `admin@unifei.edu.br`) abre
  `/admin` → "Importar processos"; os botões "Baixar modelo (CSV)" e "Baixar instruções para a IA" disparam
  download (`page.waitForEvent("download")`, nomes `modelo-importacao.csv` e `instrucoes-ia.md`); sobe via
  `setInputFiles` um CSV com uma linha válida, uma com erro e uma duplicada de processo já existente; vê "1 processo
  pronto", os selos "Novo projeto", "Erro" (com o motivo) e "Duplicado"; "Publicar 1 processo" → diálogo →
  "Confirmar e publicar" → link do processo publicado; trocar o arquivo depois da prévia limpa a tabela; usuário
  comum em `/admin/importar` → 404. Axe: `/admin/importar` com a prévia aberta, normal e alto contraste.
- [ ] **Step 2:** `pnpm vitest run --project integration tests/integration/import-route.test.ts` e
  `pnpm test:e2e e2e/importar.spec.ts` → FAIL.
- [ ] **Step 3:** rota; página (server: `requireSystemAdminPage`, cursos da instituição, `buildTemplateCsv()` e
  `buildAiInstructions()` passados ao cliente; `metadata` com `robots: { index: false }`); `import-form.tsx`
  (cliente: `<input type="file" accept=".csv,text/csv">`, "Conferir arquivo", downloads por `Blob`, "Copiar
  instruções", publicação com `ConfirmSubmitDialog` cujo resumo traz processos, projetos novos e o aviso "Os
  projetos ficam sem responsável e não há desfazer em lote; para retirar algo, use a moderação."; região
  `role="status"` para o andamento); `import-report.tsx` (resumo + tabela da spec §3.3, selo com texto e cor,
  rolagem própria `overflow-x-auto` no contêiner da tabela). Link no `/admin`.
- [ ] **Step 4:** os dois comandos → PASS; `pnpm test:e2e e2e/acessibilidade-axe.spec.ts` → PASS.
- [ ] **Step 5: commit** `feat(importar): tela de importação no admin`.

### Task 6: Aviso de "sem responsável" na vitrine

**Files:**
- Modify: `src/lib/public/queries.ts` (`getPublicOpportunity`, `getPublicProject`),
  `src/app/(public)/projeto/[slug]/page.tsx`, `src/app/(public)/processo/[slug]/page.tsx`
- Create: `src/components/vitrine/unclaimed-notice.tsx`
- Test: `tests/integration/public-queries.test.ts`, `e2e/importar.spec.ts`

**Interfaces:**
- Produces: `project.hasOwner: boolean` (via `exists` em `project_members`) no retorno das duas queries;
  `<UnclaimedNotice />` renderiza `UNCLAIMED_NOTICE` em `<p>` com `text-ink-2`, sem cor de alerta.

- [ ] **Step 1: testes que falham:** `public-queries.test.ts` — `hasOwner` falso para projeto sem membros e
  verdadeiro com OWNER, nas duas queries; no E2E da Task 5, após publicar, a página do processo e a do projeto
  mostram `UNCLAIMED_NOTICE`, e uma página de projeto com dono (`insertProcess`) não mostra.
- [ ] **Step 2:** rodar os dois → FAIL.
- [ ] **Step 3:** queries + componente + páginas.
- [ ] **Step 4:** rodar → PASS.
- [ ] **Step 5: commit** `feat(importar): aviso de projeto sem responsável na vitrine`.

### Task 7: Docs e fechamento

- [ ] D68 em `docs/DECISIONS.md` (resumo da spec §3, incluindo a rota em vez de Server Action e o porquê);
  `docs/ARCHITECTURE.md` (colunas `imported_at`/`imported_by_user_id`, rota `/api/admin/importar`, `src/lib/import`);
  `docs/PRD.md` (funcionalidade do admin).
- [ ] `pnpm lint && pnpm tsc --noEmit && pnpm test && pnpm test:e2e` verdes.
- [ ] Commit `docs(importar): D68 e arquitetura`.
