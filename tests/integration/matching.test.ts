import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { applications } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { applyToOpportunity } from "@/lib/applications/service";
import { calculateOpportunityMatch } from "@/lib/matching/engine";
import { loadMatchOpportunities, loadMatchStudent, loadViewerMatchStudent } from "@/lib/matching/load";
import { saveProfile } from "@/lib/profile/service";
import { applicationLimiter, tagCreationLimiter } from "@/lib/security/rate-limit";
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
