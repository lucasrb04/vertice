import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { studentProfiles, studentTags, tags } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { NotFoundError } from "@/lib/auth/errors";
import { ValidationError } from "@/lib/domain-errors";
import { disableEmailAlerts, getProfile, saveProfile, skipOnboarding } from "@/lib/profile/service";
import { tagCreationLimiter } from "@/lib/security/rate-limit";
import { listAreaTags } from "@/lib/tags/service";
import { getDefaultInstitution } from "@/lib/tenant";
import { resetDb } from "../helpers/db";
import { mkCourse, mkForeignInstitution, mkTag, mkUser } from "../helpers/fixtures";

beforeEach(async () => {
  await resetDb();
  await runSeed();
  tagCreationLimiter.reset();
});

let seq = 0;
const student = () => mkUser(`perfil${seq++}@unifei.edu.br`);
const tagRows = (userId: string) => db.select().from(studentTags).where(eq(studentTags.userId, userId));

describe("saveProfile e getProfile", () => {
  it("grava e relê o perfil completo", async () => {
    const user = await student();
    const course = await mkCourse("FIS", "Física");
    const [robotica, python, cad] = await Promise.all([mkTag("Robótica"), mkTag("Python"), mkTag("CAD")]);
    await saveProfile(user, {
      courseId: course.id,
      currentSemester: 4,
      preferredCategories: ["EXTENSION", "PET"],
      prefersPaidScholarship: true,
      emailAlertsEnabled: true,
      githubUrl: "https://github.com/aluno",
      interests: [{ id: robotica.id }],
      knownSkills: [{ tag: { id: python.id }, level: 3 }],
      wantToLearn: [{ id: cad.id }],
    });

    expect(await getProfile(user)).toEqual({
      courseId: course.id,
      currentSemester: 4,
      preferredCategories: ["EXTENSION", "PET"],
      prefersPaidScholarship: true,
      emailAlertsEnabled: true,
      githubUrl: "https://github.com/aluno",
      linkedinUrl: null,
      lattesUrl: null,
      portfolioUrl: null,
      onboardingCompleted: true,
      interests: [{ id: robotica.id, name: "Robótica" }],
      knownSkills: [{ id: python.id, name: "Python", level: 3 }],
      wantToLearn: [{ id: cad.id, name: "CAD" }],
    });
  });

  it("editar troca as listas", async () => {
    const user = await student();
    const [a, b] = await Promise.all([mkTag("Robótica"), mkTag("Python")]);
    await saveProfile(user, { interests: [{ id: a.id }, { id: b.id }] });
    await saveProfile(user, { interests: [{ id: a.id }], wantToLearn: [{ id: b.id }] });
    const profile = await getProfile(user);
    expect(profile.interests.map((t) => t.name)).toEqual(["Robótica"]);
    expect(profile.wantToLearn.map((t) => t.name)).toEqual(["Python"]);
    expect(await tagRows(user.id)).toHaveLength(2);
  });

  it("a mesma tag em Já sei e em Quero aprender grava as duas", async () => {
    const user = await student();
    const python = await mkTag("Python");
    await saveProfile(user, { knownSkills: [{ tag: { id: python.id }, level: 1 }], wantToLearn: [{ id: python.id }] });
    const rows = await tagRows(user.id);
    expect(rows.map((r) => r.relationType).sort()).toEqual(["KNOWN_SKILL", "WANT_TO_LEARN"]);
  });

  it("id e nome da mesma tag na mesma lista viram uma linha", async () => {
    const user = await student();
    const python = await mkTag("Python");
    await saveProfile(user, {
      knownSkills: [
        { tag: { id: python.id }, level: 2 },
        { tag: { name: "python" }, level: 3 },
      ],
    });
    expect((await getProfile(user)).knownSkills).toEqual([{ id: python.id, name: "Python", level: 2 }]);
  });

  it("cria a tag nova digitada", async () => {
    const user = await student();
    await saveProfile(user, { wantToLearn: [{ name: "Solda em Placa XYZ" }] });
    const [tag] = await db.select().from(tags).where(eq(tags.normalizedSlug, "solda-em-placa-xyz"));
    expect(tag).toMatchObject({ name: "Solda em Placa XYZ", category: "TOPIC", isVerified: false });
    expect((await getProfile(user)).wantToLearn).toEqual([{ id: tag.id, name: "Solda em Placa XYZ" }]);
  });

  it("não altera usage_count", async () => {
    const user = await student();
    const python = await mkTag("Contagem fixa", { usageCount: 5 });
    await saveProfile(user, { interests: [{ id: python.id }] });
    await saveProfile(user, { interests: [] });
    const [row] = await db.select().from(tags).where(eq(tags.id, python.id));
    expect(row.usageCount).toBe(5);
  });

  it("curso de outra instituição é erro de campo", async () => {
    const user = await student();
    const foreign = await mkForeignInstitution();
    const course = await mkCourse("XYZ", "Outro", foreign.id);
    const err = await saveProfile(user, { courseId: course.id }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.fieldErrors.courseId).toEqual(["Escolha o seu curso."]);
  });

  it("tag de outra instituição é recusada", async () => {
    const user = await student();
    const foreign = await mkForeignInstitution();
    const tag = await mkTag("Estrangeira", { institutionId: foreign.id });
    await expect(saveProfile(user, { interests: [{ id: tag.id }] })).rejects.toBeInstanceOf(NotFoundError);
    expect(await tagRows(user.id)).toHaveLength(0);
  });

  it("entrada inválida é ValidationError por campo", async () => {
    const user = await student();
    const err = await saveProfile(user, { currentSemester: 20 }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.fieldErrors.currentSemester).toBeDefined();
  });

  it("cada usuário só vê e altera o próprio perfil", async () => {
    const [a, b] = await Promise.all([student(), student()]);
    const [ta, tb] = await Promise.all([mkTag("Robótica"), mkTag("Python")]);
    await saveProfile(a, { currentSemester: 2, interests: [{ id: ta.id }] });
    await saveProfile(b, { currentSemester: 9, interests: [{ id: tb.id }] });
    const [pa, pb] = await Promise.all([getProfile(a), getProfile(b)]);
    expect(pa).toMatchObject({ currentSemester: 2, interests: [{ name: "Robótica" }] });
    expect(pb).toMatchObject({ currentSemester: 9, interests: [{ name: "Python" }] });
  });

  it("usuário sem linha recebe perfil vazio", async () => {
    const user = await student();
    expect(await getProfile(user)).toMatchObject({
      courseId: null,
      currentSemester: null,
      preferredCategories: [],
      emailAlertsEnabled: false,
      onboardingCompleted: false,
      interests: [],
      knownSkills: [],
      wantToLearn: [],
    });
  });
});

describe("links ausentes da entrada", () => {
  it("ficam como estão; vazios apagam", async () => {
    const user = await student();
    await saveProfile(user, { githubUrl: "https://github.com/aluna", lattesUrl: "https://lattes.cnpq.br/1" });
    // O onboarding não envia os links: uma aba antiga não apaga o que foi gravado depois.
    await saveProfile(user, { currentSemester: 3 });
    expect(await getProfile(user)).toMatchObject({
      currentSemester: 3,
      githubUrl: "https://github.com/aluna",
      lattesUrl: "https://lattes.cnpq.br/1",
    });
    await saveProfile(user, { githubUrl: "" });
    expect(await getProfile(user)).toMatchObject({ githubUrl: null, lattesUrl: "https://lattes.cnpq.br/1" });
  });
});

describe("skipOnboarding", () => {
  it("cria a linha e marca o onboarding como feito", async () => {
    const user = await student();
    await skipOnboarding(user);
    expect((await getProfile(user)).onboardingCompleted).toBe(true);
  });

  it("não apaga os dados já gravados", async () => {
    const user = await student();
    const python = await mkTag("Python");
    await saveProfile(user, { currentSemester: 3, interests: [{ id: python.id }] });
    await skipOnboarding(user);
    expect(await getProfile(user)).toMatchObject({ currentSemester: 3, interests: [{ name: "Python" }] });
  });
});

describe("disableEmailAlerts", () => {
  it("desliga os alertas de quem tinha ligado e só dele", async () => {
    const [ana, bia] = await Promise.all([student(), student()]);
    for (const user of [ana, bia]) await saveProfile(user, { emailAlertsEnabled: true });
    expect(await disableEmailAlerts(ana.id)).toBe(true);
    expect((await getProfile(ana)).emailAlertsEnabled).toBe(false);
    expect((await getProfile(bia)).emailAlertsEnabled).toBe(true);
    expect(await disableEmailAlerts(ana.id)).toBe(false);
  });

  it("sem perfil devolve false e não cria linha", async () => {
    const user = await student();
    expect(await disableEmailAlerts(user.id)).toBe(false);
    expect(await db.select().from(studentProfiles).where(eq(studentProfiles.userId, user.id))).toEqual([]);
  });
});

describe("listAreaTags", () => {
  it("por padrão traz todas as áreas oficiais do seed", async () => {
    const inst = await getDefaultInstitution();
    const all = await db.select().from(tags).where(eq(tags.institutionId, inst.id));
    const areas = all.filter((t) => t.category === "AREA" && t.isVerified);
    expect(areas.length).toBeGreaterThan(12);
    expect(await listAreaTags(inst.id)).toHaveLength(areas.length);
  });

  it("traz só tags AREA verificadas, por nome", async () => {
    const inst = await getDefaultInstitution();
    await mkTag("Zzz livre");
    const areas = await listAreaTags(inst.id, 50);
    expect(areas.length).toBeGreaterThan(0);
    const rows = await db.select().from(tags).where(eq(tags.institutionId, inst.id));
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const a of areas) expect(byId.get(a.id)).toMatchObject({ category: "AREA", isVerified: true });
    const names = areas.map((a) => a.name);
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y, "pt-BR")));
  });
});
