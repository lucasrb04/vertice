import { render } from "@react-email/render";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { applications, opportunityAlertDeliveries, studentProfiles, studentTags } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { calculateOpportunityMatch } from "@/lib/matching/engine";
import { loadMatchOpportunities, loadMatchStudent } from "@/lib/matching/inputs";
import { saveProfile } from "@/lib/profile/service";
import { tagCreationLimiter } from "@/lib/security/rate-limit";
import { resetDb } from "../helpers/db";
import {
  addMember,
  mkCourse,
  mkForeignInstitution,
  mkOpportunity,
  mkProject,
  mkTag,
  mkUser,
  tagOpportunity,
} from "../helpers/fixtures";

type Sent = {
  to: string;
  subject: string;
  react: Parameters<typeof render>[0];
  headers?: Record<string, string>;
};
const sent: Sent[] = [];
let providerUp = true;
vi.mock("@/lib/email/send", () => ({
  sendEmail: vi.fn(async (input: Sent) => {
    if (!providerUp) return false;
    sent.push(input);
    return true;
  }),
}));

import { sendOpportunityAlerts } from "@/lib/alerts/service";

const HOUR = 3_600_000;

beforeEach(async () => {
  await resetDb();
  await runSeed();
  tagCreationLimiter.reset();
  sent.length = 0;
  providerUp = true;
});

async function tagIds() {
  const [a, b, c, d, e] = await Promise.all(
    ["Robótica", "Visão Computacional", "Python", "ROS", "CAD"].map((name) => mkTag(name)),
  );
  return { a: a.id, b: b.id, c: c.id, d: d.id, e: e.id };
}

/** Temas {Robótica, Visão Computacional}, desenvolve ROS, categoria LAB_GROUP. */
async function compatibleProcess(
  overrides: Parameters<typeof mkOpportunity>[1] = {},
  project?: Awaited<ReturnType<typeof mkProject>>,
) {
  const t = await tagIds();
  const proj = project ?? (await mkProject({ category: "LAB_GROUP" }));
  const opp = await mkOpportunity(proj.id, { title: "Bolsista de visão", ...overrides });
  await tagOpportunity(opp.id, t.a, "THEME");
  await tagOpportunity(opp.id, t.b, "THEME");
  await tagOpportunity(opp.id, t.d, "DEVELOPED_SKILL");
  return { opp, project: proj };
}

let seq = 0;
/** Interesse Robótica, quer aprender ROS, já sabe Python → 80 no processo acima; `alsoKnowsCad` → 79. */
async function subscriber(
  opts: { alerts?: boolean; alsoKnowsCad?: boolean; noTags?: boolean } & Parameters<typeof mkUser>[1] = {},
) {
  const { alerts = true, alsoKnowsCad = false, noTags = false, ...userOpts } = opts;
  const user = await mkUser(`alerta${seq++}@unifei.edu.br`, userOpts);
  const t = await tagIds();
  await saveProfile(
    user,
    noTags
      ? { emailAlertsEnabled: alerts, preferredCategories: ["LAB_GROUP"] }
      : {
          emailAlertsEnabled: alerts,
          preferredCategories: ["LAB_GROUP"],
          interests: [{ id: t.a }],
          wantToLearn: [{ id: t.d }],
          knownSkills: [
            { tag: { id: t.c }, level: 1 },
            ...(alsoKnowsCad ? [{ tag: { id: t.e }, level: 1 as const }] : []),
          ],
        },
  );
  return user;
}

const recipients = () => sent.map((s) => s.to).sort();

describe("quem recebe", () => {
  it("score 80 recebe e 79 não", async () => {
    const { opp } = await compatibleProcess();
    const eighty = await subscriber();
    const seventyNine = await subscriber({ alsoKnowsCad: true });
    const input = (await loadMatchOpportunities([opp.id])).get(opp.id)!;
    expect(calculateOpportunityMatch((await loadMatchStudent(eighty.id))!, input).score).toBe(80);
    expect(calculateOpportunityMatch((await loadMatchStudent(seventyNine.id))!, input).score).toBe(79);

    const result = await sendOpportunityAlerts();
    expect(recipients()).toEqual([eighty.email]);
    expect(result).toEqual({ candidates: 1, emails: 1, opportunities: 1, failed: 0 });
  });

  it("quem não optou não recebe, com o mesmo perfil", async () => {
    await compatibleProcess();
    await subscriber({ alerts: false });
    expect((await sendOpportunityAlerts()).emails).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it("banido, membro do projeto, candidato, outra instituição e perfil sem tags não recebem", async () => {
    const { opp, project } = await compatibleProcess();
    await subscriber({ isBanned: true });
    const member = await subscriber();
    await addMember(project.id, member.id, "REVIEWER");
    const applicant = await subscriber();
    await db.insert(applications).values({ opportunityId: opp.id, userId: applicant.id });
    // Mesmo com as tags do processo (só possível direto no banco), outra instituição não recebe.
    const foreign = await mkForeignInstitution();
    const outsider = await mkUser(`fora${seq++}@outra.edu.br`, { institutionId: foreign.id });
    await db
      .insert(studentProfiles)
      .values({ userId: outsider.id, emailAlertsEnabled: true, preferredCategories: ["LAB_GROUP"] });
    const t = await tagIds();
    await db.insert(studentTags).values([
      { userId: outsider.id, tagId: t.a, relationType: "INTEREST" },
      { userId: outsider.id, tagId: t.d, relationType: "WANT_TO_LEARN" },
    ]);
    await subscriber({ noTags: true });
    const ok = await subscriber();

    await sendOpportunityAlerts();
    expect(recipients()).toEqual([ok.email]);
  });

  it("processo em revisão, pausado, vencido, de projeto suspenso ou criado há 73 h não alerta", async () => {
    await compatibleProcess({ status: "UNDER_REVIEW" });
    await compatibleProcess({ status: "PAUSED" });
    await compatibleProcess({ deadlineAt: new Date(Date.now() - HOUR) });
    await compatibleProcess({ createdAt: new Date(Date.now() - 73 * HOUR) });
    await compatibleProcess({}, await mkProject({ category: "LAB_GROUP", status: "SUSPENDED" }));
    await subscriber();
    const result = await sendOpportunityAlerts();
    expect(result).toEqual({ candidates: 0, emails: 0, opportunities: 0, failed: 0 });
    expect(sent).toHaveLength(0);
  });
});

describe("o e-mail", () => {
  it("traz o processo, o percentual, um motivo, o link e o descadastro", async () => {
    const { opp, project } = await compatibleProcess();
    await subscriber();
    await sendOpportunityAlerts();

    const [email] = sent;
    expect(email!.subject).toBe("Novo processo compatível: Bolsista de visão");
    const html = await render(email!.react);
    expect(html).toContain("80% compatível");
    expect(html).toContain("Desenvolve ROS, que você quer aprender.");
    expect(html).toContain(project.name);
    expect(html).toContain(`/processo/${opp.slug}`);
    expect(html).toContain("/descadastro?token=");
    expect(html).toContain("/perfil");
    expect(email!.headers?.["List-Unsubscribe"]).toMatch(/^<http.+\/api\/descadastro\?token=.+>$/);
    expect(email!.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });

  it("dois processos para a mesma pessoa vão num e-mail só", async () => {
    await compatibleProcess({ title: "Primeiro" });
    await compatibleProcess({ title: "Segundo" });
    await subscriber();
    const result = await sendOpportunityAlerts();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toBe("2 processos novos compatíveis com seu perfil");
    expect(result).toMatchObject({ emails: 1, opportunities: 2 });
  });
});

describe("sem repetição", () => {
  it("a segunda execução não reenvia", async () => {
    await compatibleProcess();
    await subscriber();
    await sendOpportunityAlerts();
    expect((await sendOpportunityAlerts()).emails).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it("duas execuções ao mesmo tempo enviam um e-mail só", async () => {
    await compatibleProcess();
    await subscriber();
    await Promise.all([sendOpportunityAlerts(), sendOpportunityAlerts()]);
    expect(sent).toHaveLength(1);
  });

  it("recusa do provedor desfaz a reserva e a execução seguinte envia", async () => {
    await compatibleProcess();
    const user = await subscriber();
    providerUp = false;
    expect(await sendOpportunityAlerts()).toMatchObject({ emails: 0, failed: 1 });
    expect(
      await db.select().from(opportunityAlertDeliveries).where(eq(opportunityAlertDeliveries.userId, user.id)),
    ).toEqual([]);
    providerUp = true;
    expect(await sendOpportunityAlerts()).toMatchObject({ emails: 1, failed: 0 });
  });
});

describe("limites", () => {
  it("até 5 processos por e-mail; o resto vai na execução seguinte", async () => {
    for (let i = 0; i < 7; i++) await compatibleProcess({ title: `Processo ${i}` });
    await subscriber();
    expect(await sendOpportunityAlerts()).toMatchObject({ emails: 1, opportunities: 5 });
    expect(await sendOpportunityAlerts()).toMatchObject({ emails: 1, opportunities: 2 });
  });

  it("até 10 processos por pessoa em 24 h", async () => {
    const user = await subscriber();
    const project = await mkProject();
    for (let i = 0; i < 9; i++) {
      const old = await mkOpportunity(project.id, { createdAt: new Date(Date.now() - 100 * HOUR) });
      await db.insert(opportunityAlertDeliveries).values({
        userId: user.id,
        opportunityId: old.id,
        sentAt: new Date(Date.now() - 2 * HOUR),
      });
    }
    await compatibleProcess({ title: "A" });
    await compatibleProcess({ title: "B" });
    expect(await sendOpportunityAlerts()).toMatchObject({ emails: 1, opportunities: 1 });
  });

  it("até 50 e-mails em 24 h, somando as execuções", async () => {
    await compatibleProcess();
    for (let i = 0; i < 51; i++) await subscriber();
    expect((await sendOpportunityAlerts()).emails).toBe(50);
    expect((await sendOpportunityAlerts()).emails).toBe(0);
    expect(new Set(recipients()).size).toBe(50);
    // Passadas 24 h da primeira execução, o teto volta e o último recebe (o processo ainda está na janela).
    expect((await sendOpportunityAlerts({ now: new Date(Date.now() + 25 * HOUR) })).emails).toBe(1);
  });

  it("o teto diário conta e-mails, não processos, e vale para todas as pessoas", async () => {
    // 48 e-mails nas últimas 24 h (um deles com dois processos): sobram 2 para esta execução.
    const project = await mkProject();
    const old = await mkOpportunity(project.id, { createdAt: new Date(Date.now() - 100 * HOUR) });
    const extra = await mkOpportunity(project.id, { createdAt: new Date(Date.now() - 100 * HOUR) });
    const sentAt = new Date(Date.now() - 2 * HOUR);
    for (let i = 0; i < 48; i++) {
      const user = await mkUser(`antigo${seq++}@unifei.edu.br`);
      await db.insert(opportunityAlertDeliveries).values({ userId: user.id, opportunityId: old.id, sentAt });
      if (i === 0)
        await db.insert(opportunityAlertDeliveries).values({ userId: user.id, opportunityId: extra.id, sentAt });
    }
    await compatibleProcess();
    for (let i = 0; i < 3; i++) await subscriber();
    expect((await sendOpportunityAlerts()).emails).toBe(2);
  });

  it("quem recebeu menos nas últimas 24 h vem antes quando o teto aperta", async () => {
    const project = await mkProject();
    const others = [];
    for (let i = 0; i < 48; i++) others.push(await mkUser(`cota${seq++}@unifei.edu.br`));
    const old = await mkOpportunity(project.id, { createdAt: new Date(Date.now() - 100 * HOUR) });
    const sentAt = new Date(Date.now() - 2 * HOUR);
    for (const user of others)
      await db.insert(opportunityAlertDeliveries).values({ userId: user.id, opportunityId: old.id, sentAt });
    // 48 + 1 e-mails hoje: sobra 1. Duas pessoas compatíveis: a que já recebeu um alerta hoje fica para depois.
    const veteran = await subscriber();
    const newcomer = await subscriber();
    const old2 = await mkOpportunity(project.id, { createdAt: new Date(Date.now() - 100 * HOUR) });
    await db.insert(opportunityAlertDeliveries).values({ userId: veteran.id, opportunityId: old2.id, sentAt });
    await compatibleProcess();
    expect((await sendOpportunityAlerts()).emails).toBe(1);
    expect(recipients()).toEqual([newcomer.email]);
  });

  it("aviso do motor vai marcado como atenção no e-mail", async () => {
    const course = await mkCourse("FIS", "Física");
    await compatibleProcess({ targetCourseIds: [course.id] });
    await subscriber();
    await sendOpportunityAlerts();
    const html = await render(sent[0]!.react);
    expect(html).toContain("Atenção: Aberto só a alguns cursos. Informe o seu no perfil para conferir.");
  });
});
