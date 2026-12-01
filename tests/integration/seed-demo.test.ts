import { count, eq, inArray } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import {
  applicationEvents,
  applications,
  courses,
  opportunities,
  opportunityTags,
  projectMembers,
  projects,
  savedOpportunities,
  studentProfiles,
  studentTags,
  tags,
  users,
} from "@/db/schema";
import { runSeed } from "@/db/seed";
import { DEMO_OWNER_EMAIL, DEMO_STUDENT_EMAIL, runDemoSeed } from "@/db/seed-demo";
import { calculateOpportunityMatch } from "@/lib/matching/engine";
import { loadMatchOpportunities, loadMatchStudent } from "@/lib/matching/inputs";
import { getPublicOpportunity, getPublicProject, searchOpportunities } from "@/lib/public/queries";
import { parseVitrineParams } from "@/lib/public/search-params";
import { getDefaultInstitution } from "@/lib/tenant";
import { resetDb } from "../helpers/db";

const total = async (t: PgTable) => (await db.select({ n: count() }).from(t))[0].n;
const now = new Date("2026-11-02T15:00:00Z");
const DAY = 24 * 3_600_000;

const bySlug = async (slug: string) => (await db.select().from(opportunities).where(eq(opportunities.slug, slug)))[0]!;
const userByEmail = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0]!;

describe("runDemoSeed", () => {
  beforeEach(async () => {
    await resetDb();
    await runSeed();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("cria projetos e processos Demo, com verificado, arquivado e encerrado", async () => {
    await runDemoSeed(now);
    const ps = await db.select().from(projects);
    const os = await db.select().from(opportunities);
    expect(ps.length).toBeGreaterThanOrEqual(3);
    expect(ps.every((p) => p.name.startsWith("Demo") && p.slug.startsWith("demo-"))).toBe(true);
    expect(os.every((o) => o.title.startsWith("Demo") && o.slug.startsWith("demo-"))).toBe(true);
    expect(ps.some((p) => p.hasInstitutionalBadge)).toBe(true);
    expect(ps.some((p) => p.status === "ARCHIVED")).toBe(true);

    const inst = await getDefaultInstitution();
    const details = await Promise.all(os.map((o) => getPublicOpportunity(inst.id, o.slug, now)));
    expect(details.every(Boolean)).toBe(true);
    expect(details.some((d) => d!.isOpen)).toBe(true);
    expect(details.some((d) => !d!.isOpen && d!.closedOn)).toBe(true);
    expect(details.some((d) => d!.tags.THEME.length > 0 && d!.courses.length > 0)).toBe(true);

    for (const p of ps) expect(await getPublicProject(inst.id, p.slug, now)).not.toBeNull();
  });

  it("o dono demo é membro OWNER de todos os projetos", async () => {
    await runDemoSeed(now);
    const [owner] = await db.select().from(users).where(eq(users.email, DEMO_OWNER_EMAIL));
    expect(owner).toBeDefined();
    const members = await db.select().from(projectMembers).where(eq(projectMembers.userId, owner!.id));
    expect(members).toHaveLength(await total(projects));
    expect(members.every((m) => m.role === "OWNER")).toBe(true);
  });

  it("é idempotente, atualiza datas e preserva contadores", async () => {
    await runDemoSeed(now);
    const before = {
      users: await total(users),
      projects: await total(projects),
      opportunities: await total(opportunities),
      members: await total(projectMembers),
      links: await total(opportunityTags),
    };
    const usage = await db.select({ id: tags.id, n: tags.usageCount }).from(tags).orderBy(tags.id);
    const [first] = await db.select().from(opportunities).orderBy(opportunities.slug).limit(1);
    await db.update(opportunities).set({ viewsCount: 7 }).where(eq(opportunities.id, first!.id));

    const later = new Date(now.getTime() + 10 * 24 * 3_600_000);
    await runDemoSeed(later);

    expect({
      users: await total(users),
      projects: await total(projects),
      opportunities: await total(opportunities),
      members: await total(projectMembers),
      links: await total(opportunityTags),
    }).toEqual(before);
    expect(await db.select({ id: tags.id, n: tags.usageCount }).from(tags).orderBy(tags.id)).toEqual(usage);
    const [again] = await db.select().from(opportunities).where(eq(opportunities.id, first!.id));
    expect(again!.viewsCount).toBe(7);
    expect(again!.deadlineAt!.getTime()).toBeGreaterThan(first!.deadlineAt!.getTime());
  });

  it("(a) extensão aberta, voluntária e sem período mínimo, achada com o filtro de Física", async () => {
    await runDemoSeed(now);
    const inst = await getDefaultInstitution();
    const { items } = await searchOpportunities(
      inst.id,
      parseVitrineParams({ course: "FIS", category: "EXTENSION" }),
      now,
    );
    const card = items.find((i) => i.slug === "demo-monitor-experimentos-fisica");
    expect(card).toMatchObject({
      category: "EXTENSION",
      scholarshipType: "VOLUNTARY",
      minSemester: null,
      isOpen: true,
    });
  });

  it("(b) IC com bolsa para Física, encerra em até 7 dias e casa com o perfil da estudante", async () => {
    await runDemoSeed(now);
    const ic = await bySlug("demo-ic-fisica-materiais");
    const [fis] = await db.select().from(courses).where(eq(courses.code, "FIS"));
    expect(ic.scholarshipType).toBe("PAID");
    expect(ic.targetCourseIds).toContain(fis!.id);
    expect(ic.deadlineAt!.getTime() - now.getTime()).toBeLessThanOrEqual(7 * DAY);
    expect(ic.deadlineAt!.getTime()).toBeGreaterThan(now.getTime());

    const inst = await getDefaultInstitution();
    const { items } = await searchOpportunities(inst.id, parseVitrineParams({ situacao: "encerrando" }), now);
    expect(items.map((i) => i.slug)).toContain("demo-ic-fisica-materiais");

    const student = await userByEmail(DEMO_STUDENT_EMAIL);
    const match = await loadMatchStudent(student.id);
    const opp = (await loadMatchOpportunities([ic.id])).get(ic.id)!;
    expect(calculateOpportunityMatch(match!, opp).score).toBeGreaterThanOrEqual(80);
  });

  it("(c) estudante com perfil de Física, uma candidatura e a IC salva", async () => {
    await runDemoSeed(now);
    const student = await userByEmail(DEMO_STUDENT_EMAIL);
    const [profile] = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, student.id));
    const [fis] = await db.select().from(courses).where(eq(courses.code, "FIS"));
    expect(profile).toMatchObject({ courseId: fis!.id, onboardingCompleted: true, emailAlertsEnabled: false });
    expect(await db.select().from(studentTags).where(eq(studentTags.userId, student.id))).not.toHaveLength(0);

    const mine = await db.select().from(applications).where(eq(applications.userId, student.id));
    expect(mine).toHaveLength(1);
    const ic = await bySlug("demo-ic-fisica-materiais");
    const saved = await db.select().from(savedOpportunities).where(eq(savedOpportunities.userId, student.id));
    expect(saved.map((s) => s.opportunityId)).toEqual([ic.id]);
  });

  it("(d) seleção pela plataforma com candidatos em etapas diferentes", async () => {
    await runDemoSeed(now);
    const d = await bySlug("demo-monitor-divulgacao-cientifica");
    expect(d.internalSelectionEnabled).toBe(true);
    expect(d.customQuestion).toBeTruthy();
    const rows = await db
      .select({ status: applications.status, email: users.email, courseId: studentProfiles.courseId })
      .from(applications)
      .innerJoin(users, eq(users.id, applications.userId))
      .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .where(eq(applications.opportunityId, d.id));
    const fictional = rows.filter((r) => r.email !== DEMO_STUDENT_EMAIL);
    expect(fictional.length).toBeGreaterThanOrEqual(3);
    expect(new Set(fictional.map((r) => r.status)).size).toBe(fictional.length);
    expect(rows.every((r) => r.courseId)).toBe(true);
    expect(rows.find((r) => r.email === DEMO_STUDENT_EMAIL)?.status).toBe("APPLIED");

    // Cada candidatura tem o evento de criação; quem saiu de "Inscrito" tem a movimentação.
    const events = await db
      .select()
      .from(applicationEvents)
      .where(
        inArray(
          applicationEvents.applicationId,
          (await db.select().from(applications)).map((a) => a.id),
        ),
      );
    expect(events.filter((e) => e.fromStatus === null)).toHaveLength(rows.length);
    expect(events.filter((e) => e.fromStatus !== null)).toHaveLength(rows.filter((r) => r.status !== "APPLIED").length);

    // Histórico em ordem: a candidatura nasce com o evento de criação, e a movimentação vem depois.
    const apps = await db.select().from(applications).where(eq(applications.opportunityId, d.id));
    for (const app of apps) {
      const mine = events.filter((e) => e.applicationId === app.id);
      const created = mine.find((e) => e.fromStatus === null)!;
      expect(created.createdAt.getTime()).toBe(app.createdAt.getTime());
      for (const move of mine.filter((e) => e.fromStatus !== null)) {
        expect(move.createdAt.getTime()).toBeGreaterThan(created.createdAt.getTime());
      }
    }
    expect(new Set(apps.map((a) => a.createdAt.getTime())).size).toBe(apps.length);
  });

  it("reaplicar não duplica pessoas nem candidaturas e devolve a etapa inicial", async () => {
    await runDemoSeed(now);
    const snapshot = async () => ({
      users: await total(users),
      profiles: await total(studentProfiles),
      studentTags: await total(studentTags),
      applications: await total(applications),
      events: await total(applicationEvents),
      saved: await total(savedOpportunities),
    });
    const before = await snapshot();
    const student = await userByEmail(DEMO_STUDENT_EMAIL);
    await db.update(applications).set({ status: "ACCEPTED" }).where(eq(applications.userId, student.id));
    // Ensaio do cenário 2: a estudante se candidata à IC e salva outro processo.
    const ic = await bySlug("demo-ic-fisica-materiais");
    const other = await bySlug("demo-monitor-experimentos-fisica");
    await db.insert(applications).values({ opportunityId: ic.id, userId: student.id });
    await db.insert(savedOpportunities).values({ userId: student.id, opportunityId: other.id });

    await runDemoSeed(new Date(now.getTime() + DAY));

    expect(await snapshot()).toEqual(before);
    const mine = await db.select().from(applications).where(eq(applications.userId, student.id));
    expect(mine.map((a) => a.status)).toEqual(["APPLIED"]);
  });

  it("recusa NODE_ENV=production sem tocar no banco", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(runDemoSeed(now)).rejects.toThrow(/produção/);
    expect(await total(projects)).toBe(0);
  });

  it("recusa banco que não é local, mesmo fora de produção", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://u:p@db.exemplo.com.br:5432/vertice");
    await expect(runDemoSeed(now)).rejects.toThrow(/local/);
    expect(await total(projects)).toBe(0);
  });
});
