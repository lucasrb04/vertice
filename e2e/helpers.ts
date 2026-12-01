import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import {
  applicationEvents,
  applications,
  courses,
  institutions,
  opportunities,
  opportunityTags,
  projectMembers,
  projects,
  reports,
  studentProfiles,
  studentTags,
  tags,
  users,
} from "../src/db/schema";
import { assertTestDatabase } from "../src/db/test-db-guard";
import { createUnsubscribeToken } from "../src/lib/email/unsubscribe-token";

// O processo do Playwright não tem o ambiente do servidor: conecta direto no banco de .env.test.
const testEnv = parseEnv(readFileSync(".env.test", "utf8"));
assertTestDatabase(testEnv.NODE_ENV ?? "", testEnv.DATABASE_URL ?? "");

// O worker do Playwright é reaproveitado entre arquivos: cada `afterAll` fecha o pool e o próximo recria.
let pool: Pool | null = null;
let dbInstance: ReturnType<typeof drizzle> | null = null;
function getDb() {
  if (!pool || !dbInstance) {
    pool = new Pool({ connectionString: testEnv.DATABASE_URL });
    dbInstance = drizzle(pool);
  }
  return dbInstance;
}

const DAY_MS = 24 * 3_600_000;

export const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

type ProjectValues = typeof projects.$inferInsert;
type OpportunityValues = typeof opportunities.$inferInsert;

export type ProcessInput = Partial<Omit<OpportunityValues, "title">> & {
  title: string;
  project?: Partial<ProjectValues>;
};

async function institutionId(): Promise<string> {
  const [inst] = await getDb()
    .select({ id: institutions.id })
    .from(institutions)
    .where(eq(institutions.slug, testEnv.DEFAULT_INSTITUTION_SLUG ?? ""));
  if (!inst) throw new Error("Instituição padrão ausente no banco de teste.");
  return inst.id;
}

/** Insere um projeto ativo com um processo aberto; `overrides` ajustam qualquer coluna. */
export async function insertProcess({ project: projectOverrides, ...overrides }: ProcessInput) {
  const instId = await institutionId();
  const suffix = randomUUID().slice(0, 8);
  const [project] = await getDb()
    .insert(projects)
    .values({
      institutionId: instId,
      slug: `projeto-e2e-${suffix}`,
      name: `Projeto ${suffix}`,
      shortDescription: "Projeto de teste.",
      category: "LAB_GROUP",
      contactEmail: "contato@unifei.edu.br",
      status: "ACTIVE",
      ...projectOverrides,
    })
    .returning();
  const [opportunity] = await getDb()
    .insert(opportunities)
    .values({
      institutionId: instId,
      projectId: project!.id,
      slug: `processo-e2e-${suffix}`,
      description: "Descrição de teste.",
      externalUrl: "https://unifei.edu.br/edital.pdf",
      deadlineAt: daysFromNow(14),
      ...overrides,
    })
    .returning();
  return { project: project!, opportunity: opportunity! };
}

/** Acrescenta um processo a um projeto já criado por `insertProcess`. */
export async function addProcess(projectId: string, overrides: Omit<ProcessInput, "project">) {
  const instId = await institutionId();
  const [opportunity] = await getDb()
    .insert(opportunities)
    .values({
      institutionId: instId,
      projectId,
      slug: `processo-e2e-${randomUUID().slice(0, 8)}`,
      description: "Descrição de teste.",
      externalUrl: "https://unifei.edu.br/edital.pdf",
      deadlineAt: daysFromNow(14),
      ...overrides,
    })
    .returning();
  return opportunity!;
}

/** Dá a um usuário já logado um papel no projeto. */
export async function addProjectMember(projectId: string, email: string, role: "OWNER" | "ADMIN" | "REVIEWER") {
  const [user] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email));
  await getDb().insert(projectMembers).values({ projectId, userId: user!.id, role });
}

/** Denúncia pendente de um usuário já logado. */
export async function insertReport(
  target: { targetType: "PROJECT" | "OPPORTUNITY"; targetId: string },
  email: string,
  reasonCode: (typeof reports.$inferInsert)["reasonCode"] = "SPAM",
  reason: string | null = null,
) {
  const [user] = await getDb()
    .select({ id: users.id, institutionId: users.institutionId })
    .from(users)
    .where(eq(users.email, email));
  await getDb()
    .insert(reports)
    .values({ institutionId: user!.institutionId, ...target, reporterUserId: user!.id, reasonCode, reason });
}

/** Candidatura de um usuário já logado, como `applyToOpportunity` grava. */
export async function insertApplication(
  opportunityId: string,
  email: string,
  status: (typeof applications.$inferInsert)["status"] = "APPLIED",
) {
  const [user] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email));
  const [app] = await getDb().insert(applications).values({ opportunityId, userId: user!.id, status }).returning();
  await getDb()
    .insert(applicationEvents)
    .values({ applicationId: app!.id, fromStatus: null, toStatus: "APPLIED", actorUserId: user!.id });
}

export async function updateCustomQuestion(opportunityId: string, customQuestion: string) {
  await getDb().update(opportunities).set({ customQuestion }).where(eq(opportunities.id, opportunityId));
}

/** Encerra o processo agora, como o "Encerrar inscrições" do painel do projeto. */
export async function closeProcess(opportunityId: string) {
  await getDb()
    .update(opportunities)
    .set({ status: "CLOSED", closedAt: new Date() })
    .where(eq(opportunities.id, opportunityId));
}

export async function updateProjectStatus(projectId: string, status: ProjectValues["status"]) {
  await getDb().update(projects).set({ status }).where(eq(projects.id, projectId));
}

async function tagId(name: string): Promise<string> {
  const [tag] = await getDb()
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.institutionId, await institutionId()), eq(tags.name, name)));
  if (!tag) throw new Error(`Tag ${name} ausente do seed.`);
  return tag.id;
}

/** Id de um curso do seed pelo código (ex.: "FIS"). */
export async function courseId(code: string): Promise<string> {
  const [course] = await getDb()
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.institutionId, await institutionId()), eq(courses.code, code)));
  if (!course) throw new Error(`Curso ${code} ausente do seed.`);
  return course.id;
}

/** Liga uma tag do seed a um processo. */
export async function tagProcess(
  opportunityId: string,
  name: string,
  relationType: (typeof opportunityTags.$inferInsert)["relationType"],
) {
  await getDb()
    .insert(opportunityTags)
    .values({ opportunityId, tagId: await tagId(name), relationType });
}

/** Perfil de um usuário já logado, gravado direto no banco (tags do seed; "já sei" no nível 1). */
export async function setStudentProfile(
  email: string,
  profile: { courseCode?: string; interests?: string[]; knownSkills?: string[]; wantToLearn?: string[] },
) {
  const [user] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email));
  const values = {
    courseId: profile.courseCode ? await courseId(profile.courseCode) : null,
    onboardingCompleted: true,
  };
  await getDb()
    .insert(studentProfiles)
    .values({ userId: user!.id, ...values })
    .onConflictDoUpdate({ target: studentProfiles.userId, set: values });
  await getDb().delete(studentTags).where(eq(studentTags.userId, user!.id));
  const groups = [
    ["INTEREST", profile.interests ?? []],
    ["KNOWN_SKILL", profile.knownSkills ?? []],
    ["WANT_TO_LEARN", profile.wantToLearn ?? []],
  ] as const;
  for (const [relationType, names] of groups) {
    for (const name of names) {
      await getDb()
        .insert(studentTags)
        .values({ userId: user!.id, tagId: await tagId(name), relationType });
    }
  }
}

async function userId(email: string): Promise<string> {
  const [user] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!user) throw new Error(`Usuário ${email} ausente.`);
  return user.id;
}

/** Liga ou desliga os alertas por e-mail de um usuário já criado. */
export async function setEmailAlerts(email: string, enabled: boolean) {
  await getDb()
    .insert(studentProfiles)
    .values({ userId: await userId(email), emailAlertsEnabled: enabled })
    .onConflictDoUpdate({ target: studentProfiles.userId, set: { emailAlertsEnabled: enabled } });
}

export async function emailAlertsEnabled(email: string): Promise<boolean | undefined> {
  const [row] = await getDb()
    .select({ on: studentProfiles.emailAlertsEnabled })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, await userId(email)));
  return row?.on;
}

/** Token do link de descadastro, assinado com o mesmo segredo do servidor de teste. */
export async function unsubscribeTokenFor(email: string): Promise<string> {
  return createUnsubscribeToken(await userId(email), testEnv.BETTER_AUTH_SECRET);
}

/** Remove todos os processos, para testes que dependem da vitrine vazia ou de uma ordem exata. */
export async function clearOpportunities(): Promise<void> {
  await getDb().delete(opportunities);
}

/** Contadores de telemetria de um processo. */
export async function opportunityCounters(id: string) {
  const [row] = await getDb()
    .select({ views: opportunities.viewsCount, clicks: opportunities.externalClicksCount })
    .from(opportunities)
    .where(eq(opportunities.id, id));
  return row!;
}

/** Ids do processo e do projeto a partir do slug do processo (ex.: os do seed de demonstração). */
export async function idsBySlug(slug: string): Promise<{ opportunityId: string; projectId: string }> {
  const [row] = await getDb()
    .select({ opportunityId: opportunities.id, projectId: opportunities.projectId })
    .from(opportunities)
    .where(eq(opportunities.slug, slug));
  if (!row) throw new Error(`Processo ${slug} não existe: rodou o seed de demonstração?`);
  return row;
}

export async function closeTestDb(): Promise<void> {
  const closing = pool;
  pool = null;
  dbInstance = null;
  await closing?.end();
}

/**
 * Inserções diretas não passam pelos serviços que atualizam o índice de busca: reconstrói-o antes de buscar por texto.
 * Roda o mesmo script de operação (`db:search:rebuild`) com o ambiente do banco de teste.
 */
export async function rebuildSearchIndex(): Promise<void> {
  execFileSync("pnpm", ["exec", "tsx", "src/db/search-rebuild.ts"], {
    env: { ...process.env, ...testEnv },
    stdio: "pipe",
  });
}

/** Cria (ou reaproveita) o usuário e grava o cookie de sessão no contexto da página. */
export async function loginAs(page: Page, email: string, name: string) {
  await page.context().clearCookies();
  const res = await page.request.post("/api/test-auth/login", { data: { email, name } });
  expect(res.status()).toBe(200);
}

/** As sete páginas principais do RNF02 (backlog V3), com os dois passos de /publicar: axe-core e zoom de 200%. */
export const MAIN_PAGES = [
  "inicial com filtros",
  "processo",
  "publicar",
  "publicar, passo 2",
  "candidatar",
  "minhas candidaturas",
  "candidatos",
  "painel",
] as const;
export type MainPage = (typeof MAIN_PAGES)[number];

/**
 * Monta os dados de uma página principal, entra com quem a vê (estudante, ou dona do projeto no Kanban) e a abre.
 * Há sempre uma candidatura, para "Minhas candidaturas" e o Kanban não ficarem vazios.
 */
export async function openMainPage(page: Page, which: MainPage) {
  // IC com bolsa: passa nos filtros da página inicial, que assim mostra o card em vez do estado vazio.
  const { project, opportunity } = await insertProcess({
    title: MAIN_TITLE,
    project: { category: "SCIENTIFIC_INIT" },
    scholarshipType: "PAID",
    scholarshipValueCents: 70_000,
    internalSelectionEnabled: true,
    customQuestion: "Por que você quer participar?",
    minSemester: 3,
  });
  const applied = await addProcess(project.id, {
    title: "Processo com candidatura enviada",
    internalSelectionEnabled: true,
  });
  const student = { email: `estudante.a11y.${randomUUID().slice(0, 8)}@unifei.edu.br`, name: "Estudante Acessível" };
  await loginAs(page, student.email, student.name);
  await insertApplication(applied.id, student.email);
  if (which === "candidatos") {
    const owner = `dona.a11y.${randomUUID().slice(0, 8)}@unifei.edu.br`;
    await loginAs(page, owner, "Dona Acessível");
    await addProjectMember(project.id, owner, "OWNER");
  }
  const paths: Record<MainPage, string> = {
    "inicial com filtros": "/?category=SCIENTIFIC_INIT&scholarship=PAID",
    processo: `/processo/${opportunity.slug}`,
    publicar: "/publicar",
    "publicar, passo 2": "/publicar",
    candidatar: `/processo/${opportunity.slug}/candidatar`,
    "minhas candidaturas": "/minhas-candidaturas",
    candidatos: `/projetos/${project.id}/processos/${applied.id}/candidatos`,
    painel: "/painel",
  };
  const res = await page.goto(paths[which]);
  expect(res?.status(), which).toBe(200);
  if (which === "publicar, passo 2") {
    await page.getByLabel("Nome do projeto").fill("Projeto das verificações");
    await page.getByRole("combobox", { name: "Categoria" }).click();
    await page.getByRole("option", { name: "Extensão" }).click();
    await page.getByLabel("Descrição curta").fill("Projeto de teste de acessibilidade.");
    await page.getByLabel("E-mail de contato").fill("contato@unifei.edu.br");
    await page.getByRole("button", { name: "Continuar" }).click();
  }
  // Nunca auditar uma tela vazia ou pela metade: a ação principal precisa estar lá.
  await expect(mainAction(page, which), which).toBeVisible();
}

const MAIN_TITLE = "Processo das verificações de acessibilidade";

/** O que cada página existe para fazer: o card na vitrine, Candidatar-se, Continuar, Publicar… */
export function mainAction(page: Page, which: MainPage) {
  const main = page.getByRole("main");
  switch (which) {
    case "inicial com filtros":
      return main.getByRole("link", { name: MAIN_TITLE });
    case "processo":
      return main.getByRole("link", { name: "Candidatar-se" });
    case "publicar":
      return main.getByRole("button", { name: "Continuar" });
    case "publicar, passo 2":
      return main.getByRole("button", { name: "Publicar", exact: true });
    case "candidatar":
      return main.getByRole("button", { name: "Enviar candidatura" });
    case "minhas candidaturas":
      return main.getByRole("link", { name: "Processo com candidatura enviada" });
    case "candidatos":
      return main.getByRole("button", { name: /^Mover para/ }).first();
    case "painel":
      return main.getByRole("link", { name: "Ver todas" });
  }
}

/** Violação do axe aceita de propósito, com o motivo (vira texto da 4.6). */
export type AxeException = { id: string; reason: string };

/** Regras WCAG 2.0/2.1 nível A e AA; falha listando regra, impacto e os primeiros elementos de cada violação. */
export async function expectNoAxeViolations(page: Page, exceptions: AxeException[] = []) {
  const allowed = new Set(exceptions.map((e) => e.id));
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found = violations
    .filter((v) => !allowed.has(v.id))
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")}: ${n.html.slice(0, 160)}`),
    }));
  expect(found).toEqual([]);
}

/** Diálogo "Confirmar…" da candidatura e da publicação (D54): confere que abriu e confirma. */
export async function confirmSubmit(page: Page, name: "Confirmar e enviar" | "Confirmar e publicar") {
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name }).click();
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/** Dia `days` depois de hoje, em DD/MM/AAAA, como a planilha da importação escreve. */
export function brDay(days: number): string {
  const [y, m, d] = new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** CSV da importação (D68) com as colunas obrigatórias preenchidas; cada linha ajusta o que quiser. */
export function importCsv(rows: Array<Record<string, string>>): Buffer {
  const base: Record<string, string> = {
    projeto_nome: "Projeto importado",
    projeto_categoria: "PET",
    projeto_descricao_curta: "Projeto divulgado por e-mail.",
    projeto_email_contato: "contato@unifei.edu.br",
    processo_titulo: "Seleção importada",
    processo_descricao: "Processo divulgado por e-mail.",
    processo_prazo: brDay(20),
    processo_link_edital: "https://unifei.edu.br/edital-importado.pdf",
  };
  const keys = Object.keys(base);
  const lines = [keys.join(","), ...rows.map((r) => keys.map((k) => csvCell({ ...base, ...r }[k] ?? "")).join(","))];
  return Buffer.from(`${lines.join("\n")}\n`, "utf8");
}
