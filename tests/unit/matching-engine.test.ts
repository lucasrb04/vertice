import { describe, expect, it } from "vitest";
import {
  calculateOpportunityMatch,
  hasMatchProfile,
  type MatchOpportunity,
  type MatchStudent,
  matchTier,
} from "@/lib/matching/engine";

const tag = (name: string) => ({ id: `id-${name}`, name });
const [A, B, X, Y] = [tag("Robótica"), tag("Aeroespacial"), tag("Finanças"), tag("Sustentabilidade")];
const [PY, C, ROS] = [tag("Python"), tag("C"), tag("ROS")];

const student = (o: Partial<MatchStudent> = {}): MatchStudent => ({
  courseId: "c1",
  preferredCategories: [],
  prefersPaidScholarship: false,
  interests: [],
  knownSkills: [],
  wantToLearn: [],
  ...o,
});
const opportunity = (o: Partial<MatchOpportunity> = {}): MatchOpportunity => ({
  category: "LAB_GROUP",
  scholarshipType: "PAID",
  targetCourseIds: [],
  themes: [],
  desiredSkills: [],
  developedSkills: [],
  ...o,
});
const texts = (r: ReturnType<typeof calculateOpportunityMatch>) => r.reasons.map((x) => x.text);

const COURSES_WARNING = "Voltado a outros cursos; confira no edital se o seu é aceito.";
const NO_COURSE_WARNING = "Aberto só a alguns cursos. Informe o seu no perfil para conferir.";
const VOLUNTARY_WARNING = "Vaga voluntária (você prefere bolsa remunerada).";

/** Tudo casando: temas iguais ao conjunto do aluno, ensina o que ele quer, pede o que ele sabe (nível 3). */
const full = {
  s: student({
    interests: [A],
    knownSkills: [{ ...PY, level: 3 }],
    wantToLearn: [ROS],
    preferredCategories: ["LAB_GROUP"],
    prefersPaidScholarship: true,
  }),
  o: opportunity({ themes: [A, PY, ROS], desiredSkills: [PY], developedSkills: [ROS], targetCourseIds: ["c1"] }),
};

describe("calculateOpportunityMatch", () => {
  it("tudo casando dá 100 e HIGH", () => {
    const r = calculateOpportunityMatch(full.s, full.o);
    expect(r.score).toBe(100);
    expect(r.tier).toBe("HIGH");
  });

  it("S_tema: cobertura (0.7) mais Jaccard (0.3)", () => {
    // |I∩T| = 1, |T| = 2, |I∪T| = 4 → 0.7·0.5 + 0.3·0.25 = 0.425; S_hab 0; S_ctx 0.75.
    const r = calculateOpportunityMatch(student({ interests: [A, X, Y] }), opportunity({ themes: [A, B] }));
    expect(r.score).toBe(30); // round((0.35·0.425 + 0.20·0.75)·100) = round(29.875)
    expect(r.tier).toBe("LOW");
    expect(texts(r)).toEqual(["Combina com o que você marcou: Robótica."]);
  });

  it("sem DESIRED_SKILL, os 45% vão para S_learn", () => {
    const s = student({ wantToLearn: [PY] });
    const developedSkills = [PY, C, ROS];
    // S_learn = 1/3 → 0.45·(1/3) + 0.15 = 0.30
    expect(calculateOpportunityMatch(s, opportunity({ developedSkills })).score).toBe(30);
    // Com DESIRED_SKILL que o aluno não sabe: 0.25·(1/3) + 0 + 0.15 ≈ 0.233
    expect(calculateOpportunityMatch(s, opportunity({ developedSkills, desiredSkills: [X] })).score).toBe(23);
  });

  it("S_tech pondera pela proficiência (0.7, 0.9, 1.0)", () => {
    const o = opportunity({ desiredSkills: [PY, C] });
    const score = (level: 1 | 2 | 3) =>
      calculateOpportunityMatch(student({ knownSkills: [{ ...PY, level }] }), o).score;
    // 0.20·ρ/2 + 0.15
    expect(score(1)).toBe(22);
    expect(score(2)).toBe(24);
    expect(score(3)).toBe(25);
    expect(texts(calculateOpportunityMatch(student({ knownSkills: [{ ...PY, level: 1 }] }), o))).toEqual([
      "Pede Python, que você já sabe.",
    ]);
  });

  it("curso fora da lista: Φ = 0.45 e aviso primeiro (D9)", () => {
    const r = calculateOpportunityMatch(full.s, { ...full.o, targetCourseIds: ["c2"] });
    expect(r.score).toBe(45);
    expect(r.tier).toBe("LOW");
    expect(r.reasons[0]).toEqual({ type: "WARNING", text: COURSES_WARNING });
  });

  it("sem curso e vaga restrita: Φ = 1 e aviso pedindo o curso", () => {
    const r = calculateOpportunityMatch({ ...full.s, courseId: null }, { ...full.o, targetCourseIds: ["c2"] });
    expect(r.score).toBe(100);
    expect(r.reasons[0]).toEqual({ type: "WARNING", text: NO_COURSE_WARNING });
  });

  it("prefere bolsa e a vaga é só voluntária: bolsa vale 0.25, com aviso", () => {
    const s = student({ interests: [A, X, Y], prefersPaidScholarship: true });
    const voluntary = calculateOpportunityMatch(s, opportunity({ themes: [A, B], scholarshipType: "VOLUNTARY" }));
    expect(voluntary.score).toBe(22); // 0.14875 + 0.20·(0.5·0.5 + 0.5·0.25)
    expect(voluntary.reasons[0]).toEqual({ type: "WARNING", text: VOLUNTARY_WARNING });
    const both = calculateOpportunityMatch(s, opportunity({ themes: [A, B], scholarshipType: "BOTH" }));
    expect(both.score).toBe(30);
    expect(texts(both)).toContain("Tem bolsa remunerada, como você prefere.");
  });

  it("categoria preferida vira motivo e conta 1.0 no contexto", () => {
    const r = calculateOpportunityMatch(
      student({ interests: [X], preferredCategories: ["EXTENSION"] }),
      opportunity({ category: "EXTENSION" }),
    );
    expect(r.score).toBe(20); // 0.20·(0.5·1 + 0.5·1)
    expect(texts(r)).toEqual(["É de Extensão, um tipo de projeto que você procura."]);
  });

  it("nunca sai de [0, 100]", () => {
    const worst = calculateOpportunityMatch(
      student({ interests: [X], prefersPaidScholarship: true }),
      opportunity({ themes: [A], scholarshipType: "VOLUNTARY", targetCourseIds: ["c2"] }),
    );
    expect(worst.score).toBe(3); // 0.45·0.20·(0.25 + 0.125)
    expect(worst.score).toBeGreaterThanOrEqual(0);
  });

  it("no máximo 3 motivos, avisos primeiro", () => {
    const r = calculateOpportunityMatch(
      { ...full.s, prefersPaidScholarship: true },
      { ...full.o, targetCourseIds: ["c2"], scholarshipType: "VOLUNTARY" },
    );
    expect(r.reasons.map((x) => x.type)).toEqual(["WARNING", "WARNING", "POSITIVE"]);
    expect(texts(r)).toEqual([COURSES_WARNING, VOLUNTARY_WARNING, "Desenvolve ROS, que você quer aprender."]);
  });

  it("nomes em ordem alfabética: um, dois, três ou mais", () => {
    const learn = (names: (typeof PY)[]) =>
      texts(calculateOpportunityMatch(student({ wantToLearn: names }), opportunity({ developedSkills: names })))[0];
    expect(learn([PY])).toBe("Desenvolve Python, que você quer aprender.");
    expect(learn([PY, C])).toBe("Desenvolve C e Python, que você quer aprender.");
    expect(learn([ROS, PY, C])).toBe("Desenvolve C, Python e mais 1, que você quer aprender.");
  });

  it("vaga sem tags não gera motivo de tag", () => {
    const r = calculateOpportunityMatch(student({ interests: [A], wantToLearn: [PY] }), opportunity());
    expect(r.score).toBe(15);
    expect(r.reasons).toEqual([]);
  });

  it("tag em Já sei e em Quero aprender conta uma vez no conjunto do aluno", () => {
    // I = {A, X}, T = {A, B}: 0.7·0.5 + 0.3·(1/3) = 0.45 → 0.35·0.45 + 0.15 = 0.3075
    const r = calculateOpportunityMatch(
      student({ interests: [X], knownSkills: [{ ...A, level: 1 }], wantToLearn: [A] }),
      opportunity({ themes: [A, B] }),
    );
    expect(r.score).toBe(31);
  });

  it("é determinístico: a ordem das listas não muda nada", () => {
    const shuffled = {
      s: { ...full.s, interests: [...full.s.interests].reverse() },
      o: { ...full.o, themes: [...full.o.themes].reverse(), developedSkills: [...full.o.developedSkills].reverse() },
    };
    const many = { ...full.o, developedSkills: [PY, C, ROS] };
    const s2 = { ...full.s, wantToLearn: [ROS, C, PY] };
    expect(calculateOpportunityMatch(shuffled.s, shuffled.o)).toEqual(calculateOpportunityMatch(full.s, full.o));
    expect(calculateOpportunityMatch(s2, many)).toEqual(
      calculateOpportunityMatch({ ...s2, wantToLearn: [PY, ROS, C] }, { ...many, developedSkills: [ROS, PY, C] }),
    );
  });
});

describe("arredondamento", () => {
  it("segue o round() da fórmula, sem o ruído do ponto flutuante", () => {
    // 0.28 + 0.14 + 0.075 = 0.495 exato → 49.5 → 50 (MEDIUM); em float puro daria 49.4999… → 49.
    const a = calculateOpportunityMatch(
      student({ interests: [A, tag("Drones")], knownSkills: [{ ...PY, level: 1 }], prefersPaidScholarship: true }),
      opportunity({ themes: [A], desiredSkills: [PY], scholarshipType: "VOLUNTARY" }),
    );
    expect(a.score).toBe(50);
    expect(a.tier).toBe("MEDIUM");
    // 0.45 + 0.20 · (0.5 + 0.125) = 0.575 → 57.5 → 58.
    const b = calculateOpportunityMatch(
      student({ wantToLearn: [ROS], preferredCategories: ["LAB_GROUP"], prefersPaidScholarship: true }),
      opportunity({ developedSkills: [ROS], scholarshipType: "VOLUNTARY" }),
    );
    expect(b.score).toBe(58);
  });
});

describe("matchTier", () => {
  it("HIGH ≥ 80, MEDIUM ≥ 50, LOW < 50 (D12)", () => {
    expect(matchTier(80)).toBe("HIGH");
    expect(matchTier(79)).toBe("MEDIUM");
    expect(matchTier(50)).toBe("MEDIUM");
    expect(matchTier(49)).toBe("LOW");
  });
});

describe("hasMatchProfile", () => {
  it("exige pelo menos uma tag em alguma lista", () => {
    expect(hasMatchProfile(student({ preferredCategories: ["PET"], prefersPaidScholarship: true }))).toBe(false);
    expect(hasMatchProfile(student({ wantToLearn: [PY] }))).toBe(true);
  });
});
