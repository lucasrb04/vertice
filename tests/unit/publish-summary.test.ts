import { describe, expect, it } from "vitest";
import { publishSummary } from "@/lib/opportunities/publish-summary";

const COURSES = { c1: "Física", c2: "Engenharia Elétrica" };

const base = {
  title: "Monitor de oficinas",
  deadline: "2026-11-30",
  applicationsOpenOn: null,
  externalUrl: "https://unifei.edu.br/edital.pdf",
  internalSelectionEnabled: false,
  customQuestion: null,
  scholarshipType: "VOLUNTARY" as const,
  fundingAgency: null,
  scholarshipValueCents: null,
  vacanciesCount: 1,
  targetCourseIds: [],
};

const value = (items: ReturnType<typeof publishSummary>, label: string) => items.find((i) => i.label === label)?.value;

describe("publishSummary", () => {
  it("só com os obrigatórios: título, prazo, edital, modalidade, vagas e cursos", () => {
    expect(publishSummary(base, { courseNames: COURSES })).toEqual([
      { label: "Título", value: "Monitor de oficinas" },
      { label: "Inscrições até", value: "30/11/2026" },
      { label: "Como se inscrever", value: "Edital externo" },
      { label: "Link do edital", value: "https://unifei.edu.br/edital.pdf" },
      { label: "Modalidade", value: "Voluntário" },
      { label: "Vagas", value: "1 vaga" },
      { label: "Cursos", value: "Todos os cursos" },
    ]);
  });

  it("no wizard, o projeto vem primeiro", () => {
    expect(publishSummary(base, { courseNames: COURSES, projectName: "Lab de Robótica" })[0]).toEqual({
      label: "Projeto",
      value: "Lab de Robótica",
    });
  });

  it("abertura futura, seleção pela plataforma com pergunta e sem edital", () => {
    const items = publishSummary(
      {
        ...base,
        applicationsOpenOn: "2026-11-20",
        externalUrl: null,
        internalSelectionEnabled: true,
        customQuestion: "Por que você quer participar?",
      },
      { courseNames: COURSES },
    );
    expect(value(items, "Abertura das inscrições")).toBe("20/11/2026");
    expect(value(items, "Como se inscrever")).toBe("Inscrição pelo Vértice");
    expect(value(items, "Link do edital")).toBeUndefined();
    expect(items).toContainEqual({
      label: "Pergunta aos candidatos",
      value: "Por que você quer participar?",
      long: true,
    });
  });

  it("bolsa com valor e agência, várias vagas e cursos escolhidos", () => {
    const items = publishSummary(
      {
        ...base,
        scholarshipType: "PAID",
        fundingAgency: "FAPEMIG",
        scholarshipValueCents: 70_000,
        vacanciesCount: 3,
        targetCourseIds: ["c1", "c2"],
      },
      { courseNames: COURSES },
    );
    expect(value(items, "Modalidade")).toBe("Bolsa de R$ 700/mês · FAPEMIG");
    expect(value(items, "Vagas")).toBe("3 vagas");
    expect(value(items, "Cursos")).toBe("Física, Engenharia Elétrica");
  });
});
