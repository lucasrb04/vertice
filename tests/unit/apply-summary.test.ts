import { describe, expect, it } from "vitest";
import { applySummary } from "@/lib/applications/apply-summary";

const base = {
  opportunityTitle: "Bolsista de visão computacional",
  courseName: "Engenharia de Computação",
  semester: 5,
  profileLink: "https://github.com/ana",
  question: null,
  answer: null,
};

describe("applySummary", () => {
  it("lista o que a equipe vai ver, na ordem do formulário", () => {
    expect(applySummary(base)).toEqual([
      { label: "Processo", value: "Bolsista de visão computacional" },
      { label: "Curso", value: "Engenharia de Computação" },
      { label: "Período", value: "5º período" },
      { label: "Link de perfil", value: "https://github.com/ana" },
    ]);
  });

  it("link vazio aparece como não informado", () => {
    expect(applySummary({ ...base, profileLink: null })).toContainEqual({
      label: "Link de perfil",
      value: "Não informado",
    });
  });

  it("com pergunta, a resposta entra como texto longo com a pergunta no rótulo", () => {
    const items = applySummary({ ...base, question: "Por que você quer entrar?", answer: "Quero aprender." });
    expect(items.at(-1)).toEqual({ label: "Por que você quer entrar?", value: "Quero aprender.", long: true });
  });
});
