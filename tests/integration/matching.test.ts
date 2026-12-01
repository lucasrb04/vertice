import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { applications } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { applyToOpportunity } from "@/lib/applications/service";
import { calculateOpportunityMatch, type MatchStudent } from "@/lib/matching/engine";
import { loadMatchStudents } from "@/lib/matching/inputs";
import { findViewerMatch, loadMatchOpportunities, loadMatchStudent, loadViewerMatchStudent } from "@/lib/matching/load";
import { saveProfile } from "@/lib/profile/service";
import { PAGE_SIZE, searchOpportunities } from "@/lib/public/queries";
import { parseVitrineParams } from "@/lib/public/search-params";
import { applicationLimiter, tagCreationLimiter } from "@/lib/security/rate-limit";
import { getDefaultInstitution } from "@/lib/tenant";
import { resetDb } from "../helpers/db";
import { mkCourse, mkOpportunity, mkProject, mkTag, mkUser, tagOpportunity } from "../helpers/fixtures";

beforeEach(async () => {
  await resetDb();
  await runSeed();
  tagCreationLimiter.reset();
  applicationLimiter.reset();
});

let seq = 0;
const student = (opts: Parameters<typeof mkUser>[1] = {}) => mkUser(`match${seq++}@unifei.edu.br`, opts);

describe("loadMatchStudent", () => {
  it("sem linha ou sem tags → null", async () => {
    const user = await student();
    expect(await loadMatchStudent(user.id)).toBeNull();
    await saveProfile(user, { currentSemester: 3, preferredCategories: ["PET"] });
    expect(await loadMatchStudent(user.id)).toBeNull();
  });

  it("monta curso, preferências e as três listas, com o nível de Já sei", async () => {
    const user = await student();
    const course = await mkCourse("FIS", "Física");
    const [rob, py, ros] = await Promise.all([mkTag("Robótica"), mkTag("Python"), mkTag("ROS")]);
    await saveProfile(user, {
      courseId: course.id,
      preferredCategories: ["EXTENSION"],
      prefersPaidScholarship: true,
      interests: [{ id: rob.id }],
      knownSkills: [{ tag: { id: py.id }, level: 2 }],
      wantToLearn: [{ id: ros.id }],
    });
    expect(await loadMatchStudent(user.id)).toEqual({
      courseId: course.id,
      preferredCategories: ["EXTENSION"],
      prefersPaidScholarship: true,
      interests: [{ id: rob.id, name: "Robótica" }],
      knownSkills: [{ id: py.id, name: "Python", level: 2 }],
      wantToLearn: [{ id: ros.id, name: "ROS" }],
    });
  });
});

describe("loadMatchStudents", () => {
  it("em lote, o mesmo que loadMatchStudent para cada um, sem quem não tem tag", async () => {
    const [ana, bia, cris] = await Promise.all([student(), student(), student()]);
    const course = await mkCourse("FIS", "Física");
    const [rob, py, ros] = await Promise.all([mkTag("Robótica"), mkTag("Python"), mkTag("ROS")]);
    await saveProfile(ana, {
      courseId: course.id,
      preferredCategories: ["PET"],
      interests: [{ id: rob.id }],
      knownSkills: [{ tag: { id: py.id }, level: 3 }],
    });
    await saveProfile(bia, { prefersPaidScholarship: true, wantToLearn: [{ id: ros.id }, { id: py.id }] });
    await saveProfile(cris, { currentSemester: 2 });

    const map = await loadMatchStudents([ana.id, bia.id, cris.id]);
    expect([...map.keys()].sort()).toEqual([ana.id, bia.id].sort());
    expect(map.get(ana.id)).toEqual(await loadMatchStudent(ana.id));
    expect(map.get(bia.id)).toEqual(await loadMatchStudent(bia.id));
    expect(await loadMatchStudents([])).toEqual(new Map());
  });
});

describe("loadViewerMatchStudent", () => {
  it("sem sessão ou banido → null", async () => {
    expect(await loadViewerMatchStudent(null)).toBeNull();
    const banned = await student({ isBanned: true });
    const py = await mkTag("Python");
    await saveProfile(banned, { interests: [{ id: py.id }] });
    expect(await loadViewerMatchStudent({ id: banned.id })).toBeNull();
  });

  it("com sessão e perfil → aluno", async () => {
    const user = await student();
    const py = await mkTag("Python");
    await saveProfile(user, { interests: [{ id: py.id }] });
    expect((await loadViewerMatchStudent({ id: user.id }))?.interests).toEqual([{ id: py.id, name: "Python" }]);
  });
});

describe("loadMatchOpportunities", () => {
  it("carrega em lote categoria, bolsa, cursos e tags por relação", async () => {
    const project = await mkProject({ category: "EXTENSION" });
    const course = await mkCourse("FIS", "Física");
    const a = await mkOpportunity(project.id, { scholarshipType: "VOLUNTARY", targetCourseIds: [course.id] });
    const b = await mkOpportunity(project.id);
    const [rob, py, ros] = await Promise.all([mkTag("Robótica"), mkTag("Python"), mkTag("ROS")]);
    await tagOpportunity(a.id, rob.id, "THEME");
    await tagOpportunity(a.id, py.id, "DESIRED_SKILL");
    await tagOpportunity(a.id, ros.id, "DEVELOPED_SKILL");

    const map = await loadMatchOpportunities([a.id, b.id]);
    expect(map.get(a.id)).toEqual({
      category: "EXTENSION",
      scholarshipType: "VOLUNTARY",
      targetCourseIds: [course.id],
      themes: [{ id: rob.id, name: "Robótica" }],
      desiredSkills: [{ id: py.id, name: "Python" }],
      developedSkills: [{ id: ros.id, name: "ROS" }],
    });
    expect(map.get(b.id)).toMatchObject({ themes: [], desiredSkills: [], developedSkills: [] });
    expect((await loadMatchOpportunities([])).size).toBe(0);
  });
});

describe("snapshot na candidatura", () => {
  async function setup() {
    const project = await mkProject({ category: "EXTENSION" });
    const fis = await mkCourse("FIS", "Física");
    const cco = await mkCourse("CCO", "Ciência da Computação");
    const opp = await mkOpportunity(project.id, { internalSelectionEnabled: true, targetCourseIds: [fis.id] });
    const ros = await mkTag("ROS");
    await tagOpportunity(opp.id, ros.id, "DEVELOPED_SKILL");
    return { opp, fis, cco, ros };
  }
  const snapshot = async (oppId: string) =>
    (await db.select().from(applications).where(eq(applications.opportunityId, oppId)))[0].matchScoreSnapshot;

  it("com perfil grava o score, usando o curso informado na candidatura (d)", async () => {
    const { opp, fis, cco, ros } = await setup();
    const user = await student();
    // No perfil o curso é outro; a candidatura informa Física, que é a da vaga.
    await saveProfile(user, { courseId: cco.id, wantToLearn: [{ id: ros.id }] });
    await applyToOpportunity(user, { opportunitySlug: opp.slug, courseId: fis.id, currentSemester: 4 });

    const expected = calculateOpportunityMatch(
      (await loadMatchStudent(user.id))!,
      (await loadMatchOpportunities([opp.id])).get(opp.id)!,
    );
    expect(expected.score).toBeGreaterThan(0);
    expect(await snapshot(opp.id)).toBe(expected.score);
    expect((await loadMatchStudent(user.id))?.courseId).toBe(fis.id);
  });

  it("sem perfil continua null (D45)", async () => {
    const { opp, fis } = await setup();
    const user = await student();
    await applyToOpportunity(user, { opportunitySlug: opp.slug, courseId: fis.id, currentSemester: 4 });
    expect(await snapshot(opp.id)).toBeNull();
  });
});

describe("vitrine com compatibilidade", () => {
  const DAY = 24 * 3_600_000;
  const learner = (ros: { id: string; name: string }): MatchStudent => ({
    courseId: null,
    preferredCategories: [],
    prefersPaidScholarship: false,
    interests: [],
    knownSkills: [],
    wantToLearn: [ros],
  });
  const list = async (raw: Record<string, string>, student: MatchStudent | null) =>
    searchOpportunities((await getDefaultInstitution()).id, parseVitrineParams(raw), new Date(), { student });

  /** A (60%), C (30%) e B (15%), criados nessa ordem: por recência a ordem é B, C, A. */
  async function setup() {
    const project = await mkProject();
    const [ros, py, c] = await Promise.all([mkTag("ROS"), mkTag("Python"), mkTag("C")]);
    const a = await mkOpportunity(project.id, { title: "A", createdAt: new Date(Date.now() - 3 * DAY) });
    await tagOpportunity(a.id, ros.id, "DEVELOPED_SKILL");
    const cOpp = await mkOpportunity(project.id, { title: "C", createdAt: new Date(Date.now() - 2 * DAY) });
    for (const t of [ros, py, c]) await tagOpportunity(cOpp.id, t.id, "DEVELOPED_SKILL");
    await mkOpportunity(project.id, { title: "B", createdAt: new Date(Date.now() - DAY) });
    return { project, ros };
  }

  it("anexa o resultado do motor aos cards abertos, só com aluno", async () => {
    const { ros } = await setup();
    const withStudent = await list({}, learner(ros));
    expect(withStudent.items.map((i) => [i.title, i.match?.score])).toEqual([
      ["B", 15],
      ["C", 30],
      ["A", 60],
    ]);
    expect(withStudent.items[2].match?.reasons[0].text).toBe("Desenvolve ROS, que você quer aprender.");
    expect((await list({}, null)).items.every((i) => i.match === null)).toBe(true);
  });

  it("sort=match ordena por score, com os abertos antes dos encerrados", async () => {
    const { project, ros } = await setup();
    const closed = await mkOpportunity(project.id, { title: "Encerrada", deadlineAt: new Date(Date.now() - DAY) });
    await tagOpportunity(closed.id, ros.id, "DEVELOPED_SKILL");
    const r = await list({ sort: "match", encerrados: "1" }, learner(ros));
    expect(r.items.map((i) => i.title)).toEqual(["A", "C", "B", "Encerrada"]);
    expect(r.items[3].match).toBeNull();
  });

  it("sort=match em todos (D70): encerrados do encerramento mais recente, não pela data de cadastro", async () => {
    const { project, ros } = await setup();
    const created = new Date(Date.now() - 30 * DAY);
    for (const days of [9, 2, 5, 1]) {
      await mkOpportunity(project.id, {
        title: `Venceu há ${days} dias`,
        deadlineAt: new Date(Date.now() - days * DAY),
        createdAt: created,
      });
    }
    const r = await list({ sort: "match", situacao: "todos" }, learner(ros));
    expect(r.items.slice(3).map((i) => i.title)).toEqual([
      "Venceu há 1 dias",
      "Venceu há 2 dias",
      "Venceu há 5 dias",
      "Venceu há 9 dias",
    ]);
  });

  it("pagina depois de ordenar: página 2 continua a 1, sem repetir", async () => {
    const project = await mkProject();
    const ros = await mkTag("ROS");
    // 14 vagas; a i-ésima ensina ROS entre i+1 habilidades, então o score cai com i.
    for (let i = 0; i < PAGE_SIZE + 2; i++) {
      const o = await mkOpportunity(project.id, { title: `V${String(i).padStart(2, "0")}` });
      await tagOpportunity(o.id, ros.id, "DEVELOPED_SKILL");
      for (let k = 0; k < i; k++) await tagOpportunity(o.id, (await mkTag(`F${i}-${k}`)).id, "DEVELOPED_SKILL");
    }
    const p1 = await list({ sort: "match" }, learner(ros));
    const p2 = await list({ sort: "match", page: "2" }, learner(ros));
    const all = [...p1.items, ...p2.items];
    expect(p1.items).toHaveLength(PAGE_SIZE);
    expect(new Set(all.map((i) => i.title)).size).toBe(PAGE_SIZE + 2);
    const scores = all.map((i) => i.match!.score);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
    expect(p1.total).toBe(PAGE_SIZE + 2);
  });

  it("busca + match: só os resultados da busca, por score", async () => {
    const { project, ros } = await setup();
    // A mais compatível é a mais antiga: por recência viria por último.
    const robotB = await mkOpportunity(project.id, {
      title: "Robótica avançada",
      createdAt: new Date(Date.now() - 9 * DAY),
    });
    await tagOpportunity(robotB.id, ros.id, "DEVELOPED_SKILL");
    await mkOpportunity(project.id, { title: "Robótica básica" });
    const r = await list({ q: "robotica", sort: "match" }, learner(ros));
    expect(r.items.map((i) => i.title)).toEqual(["Robótica avançada", "Robótica básica"]);
  });

  it("sort=match sem aluno cai no padrão", async () => {
    await setup();
    expect((await list({ sort: "match" }, null)).items.map((i) => i.title)).toEqual(["B", "C", "A"]);
  });
});

describe("findViewerMatch", () => {
  it("com perfil e processo aberto calcula; encerrado, nada", async () => {
    const project = await mkProject();
    const opp = await mkOpportunity(project.id);
    const ros = await mkTag("ROS");
    await tagOpportunity(opp.id, ros.id, "DEVELOPED_SKILL");
    const user = await student();
    await saveProfile(user, { wantToLearn: [{ id: ros.id }] });
    expect(await findViewerMatch({ id: user.id }, opp.id, true)).toMatchObject({
      showInvite: false,
      match: { score: 60 },
    });
    expect(await findViewerMatch({ id: user.id }, opp.id, false)).toEqual({ showInvite: false, match: null });
  });

  it("sem perfil e processo aberto: convite", async () => {
    const project = await mkProject();
    const opp = await mkOpportunity(project.id);
    const user = await student();
    expect(await findViewerMatch({ id: user.id }, opp.id, true)).toEqual({ showInvite: true, match: null });
    expect(await findViewerMatch({ id: user.id }, opp.id, false)).toEqual({ showInvite: false, match: null });
  });

  it("erro no cálculo não derruba nada: sem selo e sem convite", async () => {
    const user = await student();
    const ros = await mkTag("ROS");
    await saveProfile(user, { wantToLearn: [{ id: ros.id }] });
    // Id inválido faz o Postgres recusar a consulta das vagas.
    expect(await findViewerMatch({ id: user.id }, "não-é-uuid", true)).toEqual({ showInvite: false, match: null });
  });
});
