import { describe, expect, it } from "vitest";
import { HTTPS_ONLY } from "@/lib/validation/common";
import { profileSchema, REPEATED_TAG } from "@/lib/validation/profile";

const ID = "6f1c1f4e-8a3b-4c2d-9e5f-1a2b3c4d5e6f";
const messages = (input: unknown) => {
  const r = profileSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
const paths = (input: unknown) => {
  const r = profileSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("profileSchema", () => {
  it("perfil vazio é válido, com listas vazias, nulos e alertas desligados", () => {
    expect(profileSchema.parse({})).toEqual({
      courseId: null,
      currentSemester: null,
      preferredCategories: [],
      prefersPaidScholarship: false,
      interests: [],
      knownSkills: [],
      wantToLearn: [],
      emailAlertsEnabled: false,
      githubUrl: null,
      linkedinUrl: null,
      lattesUrl: null,
      portfolioUrl: null,
    });
  });

  it("curso vazio vira null; curso que não é uuid é recusado", () => {
    expect(profileSchema.parse({ courseId: "" }).courseId).toBeNull();
    expect(messages({ courseId: "abc" })).toContain("Escolha o seu curso.");
  });

  it("período fora de 1–12 é recusado", () => {
    expect(paths({ currentSemester: 0 })).toEqual(["currentSemester"]);
    expect(paths({ currentSemester: 13 })).toEqual(["currentSemester"]);
    expect(profileSchema.parse({ currentSemester: 12 }).currentSemester).toBe(12);
  });

  it("nível de proficiência fora de 1–3 é recusado", () => {
    expect(paths({ knownSkills: [{ tag: { id: ID }, level: 0 }] })).toEqual(["knownSkills.0.level"]);
    expect(paths({ knownSkills: [{ tag: { id: ID }, level: 4 }] })).toEqual(["knownSkills.0.level"]);
    expect(profileSchema.safeParse({ knownSkills: [{ tag: { id: ID }, level: 3 }] }).success).toBe(true);
  });

  it("mais de 10 tags numa lista é recusado", () => {
    const eleven = Array.from({ length: 11 }, (_, i) => ({ name: `Tag ${i}` }));
    expect(messages({ interests: eleven })).toContain("No máximo 10 tags.");
    expect(messages({ wantToLearn: eleven })).toContain("No máximo 10 tags.");
  });

  it("categoria fora da lista é recusada; repetida é deduplicada", () => {
    expect(paths({ preferredCategories: ["FOO"] })).toEqual(["preferredCategories.0"]);
    expect(profileSchema.parse({ preferredCategories: ["PET", "PET"] }).preferredCategories).toEqual(["PET"]);
  });

  it("link http é recusado", () => {
    expect(messages({ githubUrl: "http://github.com/aluno" })).toContain(HTTPS_ONLY);
    expect(profileSchema.parse({ githubUrl: "https://github.com/aluno" }).githubUrl).toBe("https://github.com/aluno");
  });

  it("a mesma tag repetida numa lista é recusada, por id ou por nome", () => {
    expect(messages({ interests: [{ id: ID }, { id: ID }] })).toContain(REPEATED_TAG);
    expect(messages({ wantToLearn: [{ name: "Python" }, { name: " python " }] })).toContain(REPEATED_TAG);
    expect(
      messages({
        knownSkills: [
          { tag: { name: "Python" }, level: 1 },
          { tag: { name: "PYTHON" }, level: 2 },
        ],
      }),
    ).toContain(REPEATED_TAG);
  });

  it("a mesma tag em Já sei e em Quero aprender é aceita", () => {
    const r = profileSchema.safeParse({ knownSkills: [{ tag: { id: ID }, level: 1 }], wantToLearn: [{ id: ID }] });
    expect(r.success).toBe(true);
  });
});
