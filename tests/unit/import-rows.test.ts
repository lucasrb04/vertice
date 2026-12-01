import { describe, expect, it } from "vitest";
import { IMPORT_COLUMNS } from "@/lib/import/columns";
import { NO_LINK_NOR_CONTACT } from "@/lib/import/messages";
import { normalizeKey, validateRow } from "@/lib/import/rows";
import { makeOpportunitySchema } from "@/lib/validation/opportunity";
import { projectInputSchema } from "@/lib/validation/project";

const TODAY = "2026-12-01";
const FIS = "11111111-1111-4111-8111-111111111111";
const MAT = "22222222-2222-4222-8222-222222222222";
const courseIdByCode = new Map([
  ["FIS", FIS],
  ["MAT", MAT],
]);

const BASE: Record<string, string> = {
  projeto_nome: "PET Formação de Professores",
  projeto_categoria: "PET",
  projeto_descricao_curta: "Programa de Educação Tutorial.",
  projeto_email_contato: "pet@unifei.edu.br",
  processo_titulo: "Seleção de alunos 2027",
  processo_descricao: "Processo seletivo de alunos.",
  processo_prazo: "11/03/2027",
  processo_link_edital: "https://bit.ly/PETUnifei",
};

const run = (overrides: Record<string, string> = {}, line = 2) =>
  validateRow({ line, values: { ...BASE, ...overrides } }, { today: TODAY, courseIdByCode });

function errorsOf(overrides: Record<string, string>): string[] {
  const result = run(overrides);
  if (result.ok) throw new Error("esperava linha inválida");
  return result.row.errors;
}

describe("validateRow", () => {
  it("linha completa vira as mesmas entradas que os schemas do wizard dariam", () => {
    const result = run({
      projeto_sigla: "PET-FPCE",
      projeto_coordenador: "Adhimar Flávio Oliveira",
      projeto_site: "https://unifei.edu.br/pet",
      processo_vagas: "7",
      processo_bolsa: "AMBOS",
      processo_valor_bolsa: "700,00",
      processo_horas_semanais: "12",
      processo_abertura: "14/12/2026",
      processo_cursos: "FIS; mat",
      processo_periodo_minimo: "2",
      processo_sem_acumulo_bolsa: "sim",
      tags_tema: "Ensino; Física;;",
      origem_assunto: "Edital PET nº 593/2026",
      origem_data: "24/11/2026",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { row } = result;
    expect(row.line).toBe(2);
    expect(row.origin).toEqual({ subject: "Edital PET nº 593/2026", date: "24/11/2026" });
    expect(row.project).toEqual(
      projectInputSchema.parse({
        name: "PET Formação de Professores",
        acronym: "PET-FPCE",
        category: "PET",
        advisorName: "Adhimar Flávio Oliveira",
        shortDescription: "Programa de Educação Tutorial.",
        contactEmail: "pet@unifei.edu.br",
        websiteUrl: "https://unifei.edu.br/pet",
      }),
    );
    expect(row.opportunity).toEqual(
      makeOpportunitySchema({ today: TODAY, imported: true }).parse({
        title: "Seleção de alunos 2027",
        description: "Processo seletivo de alunos.",
        vacanciesCount: 7,
        deadline: "2027-03-11",
        externalUrl: "https://bit.ly/PETUnifei",
        internalSelectionEnabled: false,
        scholarshipType: "BOTH",
        scholarshipValue: "700,00",
        weeklyHours: 12,
        applicationsOpenOn: "2026-12-14",
        targetCourseIds: [FIS, MAT],
        minSemester: 2,
        noOtherScholarship: true,
        tags: { THEME: [{ name: "Ensino" }, { name: "Física" }], DESIRED_SKILL: [], DEVELOPED_SKILL: [] },
      }),
    );
    expect(row.opportunity.internalSelectionEnabled).toBe(false);
    expect(row.opportunity.customQuestion).toBeNull();
    expect(row.projectKey).toBe(normalizeKey("PET Formação de Professores"));
    expect(row.titleKey).toBe(normalizeKey("Seleção de alunos 2027"));
  });

  it("colunas opcionais ausentes do cabeçalho usam os padrões", () => {
    const result = run();
    expect(result.ok && result.row.opportunity).toMatchObject({
      vacanciesCount: 1,
      scholarshipType: "VOLUNTARY",
      noOtherScholarship: false,
      targetCourseIds: [],
    });
    expect(result.ok && result.row.origin).toEqual({ subject: null, date: null });
  });

  it("aceita data em AAAA-MM-DD", () => {
    const result = run({ processo_prazo: "2027-03-11" });
    expect(result.ok && result.row.opportunity.deadline).toBe("2027-03-11");
  });

  it("data inexistente é inválida", () => {
    expect(errorsOf({ processo_prazo: "31/02/2027" })).toEqual(["processo_prazo: Data inválida."]);
  });

  it("prazo passado entra como histórico (D69)", () => {
    const result = run({ processo_prazo: "30/03/2026" });
    expect(result.ok && result.row.opportunity.deadline).toBe("2026-03-30");
  });

  it("prazo vazio vira inscrições contínuas (D69)", () => {
    const result = run({ processo_prazo: "" });
    expect(result.ok && result.row.opportunity.deadline).toBeNull();
  });

  it("palavra no lugar do prazo é data inválida: a célula deve ficar vazia", () => {
    expect(errorsOf({ processo_prazo: "indeterminado" })).toEqual(["processo_prazo: Data inválida."]);
  });

  it("coluna de prazo ausente do cabeçalho também é contínuo", () => {
    const { processo_prazo: _, ...values } = BASE;
    const result = validateRow({ line: 2, values }, { today: TODAY, courseIdByCode });
    expect(result.ok && result.row.opportunity.deadline).toBeNull();
  });

  it("booleano aceita só SIM ou NAO", () => {
    expect(run({ processo_sem_acumulo_bolsa: "nao" }).ok).toBe(true);
    expect(errorsOf({ processo_sem_acumulo_bolsa: "talvez" })).toEqual(["processo_sem_acumulo_bolsa: Use SIM ou NAO."]);
  });

  it("categoria em minúsculas é aceita e código desconhecido é recusado", () => {
    expect(run({ projeto_categoria: "pet" }).ok).toBe(true);
    expect(errorsOf({ projeto_categoria: "XYZ" })).toEqual([
      "projeto_categoria: Valor inválido. Use IC, EXTENSAO, PROJETO_ESPECIAL, PET, EMPRESA_JUNIOR, LABORATORIO ou OUTRO.",
    ]);
  });

  it("categoria vazia é recusada com a mensagem do schema", () => {
    expect(errorsOf({ projeto_categoria: "" })).toEqual(["projeto_categoria: Escolha uma categoria."]);
  });

  it("tipo de bolsa desconhecido é recusado", () => {
    expect(errorsOf({ processo_bolsa: "REMUNERADA" })).toEqual([
      "processo_bolsa: Valor inválido. Use VOLUNTARIO, BOLSA ou AMBOS.",
    ]);
  });

  it("código de curso desconhecido é recusado e repetido é ignorado", () => {
    expect(errorsOf({ processo_cursos: "FIS;XYZ" })).toEqual(["processo_cursos: Curso desconhecido: XYZ."]);
    const result = run({ processo_cursos: "FIS;fis" });
    expect(result.ok && result.row.opportunity.targetCourseIds).toEqual([FIS]);
  });

  it("número inválido e vazio", () => {
    expect(errorsOf({ processo_vagas: "sete" })).toEqual(["processo_vagas: Número inválido."]);
    const result = run({ processo_vagas: "" });
    expect(result.ok && result.row.opportunity.vacanciesCount).toBe(1);
  });

  it("número fora da faixa usa a mensagem do schema, prefixada", () => {
    const [error] = errorsOf({ processo_horas_semanais: "40" });
    expect(error).toMatch(/^processo_horas_semanais: /);
  });

  it("e-mail e telefone saem das descrições; o primeiro e-mail vira o contato se faltar (D69)", () => {
    const result = run({
      projeto_email_contato: "",
      processo_link_edital: "",
      projeto_descricao: "Equipe de robótica. Fale com d2023002823@unifei.edu.br.",
      processo_descricao: "Mande currículo para outro@gmail.com ou WhatsApp (35) 98871-2364.",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.row.contactStripped).toBe(true);
    expect(result.row.project.contactEmail).toBe("d2023002823@unifei.edu.br");
    expect(result.row.project.description).toBe("Equipe de robótica. Fale com o contato do projeto.");
    expect(result.row.opportunity.description).toBe(
      "Mande currículo para o contato do projeto ou WhatsApp o contato do projeto.",
    );
    expect(result.row.opportunity.applyByContact).toBe(true);
  });

  it("com e-mail de contato preenchido, ele é mantido e a descrição é limpa", () => {
    const cleaned = run({ processo_descricao: "Dúvidas: fulano@gmail.com" });
    expect(cleaned.ok && cleaned.row.project.contactEmail).toBe("pet@unifei.edu.br");
    expect(cleaned.ok && cleaned.row.opportunity.description).toBe("Dúvidas: o contato do projeto");
    const untouched = run();
    expect(untouched.ok && untouched.row.contactStripped).toBe(false);
  });

  it("e-mail de contato vazio é aceito quando há link (D69)", () => {
    const result = run({ projeto_email_contato: "" });
    expect(result.ok && result.row.project.contactEmail).toBeNull();
  });

  it("sem link e sem e-mail de contato não há como se inscrever", () => {
    expect(errorsOf({ projeto_email_contato: "", processo_link_edital: "" })).toEqual([NO_LINK_NOR_CONTACT]);
  });

  it("e-mail de contato preenchido continua validado", () => {
    expect(errorsOf({ projeto_email_contato: "fulano(at)unifei" })).toEqual([
      "projeto_email_contato: E-mail inválido.",
    ]);
  });

  it("link do edital vazio liga a inscrição pelo contato do projeto (D69)", () => {
    const result = run({ processo_link_edital: "" });
    expect(result.ok && result.row.opportunity).toMatchObject({ externalUrl: null, applyByContact: true });
    const linked = run();
    expect(linked.ok && linked.row.opportunity.applyByContact).toBe(false);
  });

  it("link http é recusado", () => {
    expect(errorsOf({ processo_link_edital: "http://bit.ly/x" })).toEqual([
      "processo_link_edital: Use um link começando com https://",
    ]);
  });

  it("junta vários erros, de projeto e de processo, prefixados pela coluna", () => {
    const errors = errorsOf({
      projeto_email_contato: "sem-arroba",
      projeto_descricao_curta: "",
      processo_titulo: "Oi",
    });
    expect(errors).toHaveLength(3);
    expect(errors.some((e) => e.startsWith("projeto_email_contato: "))).toBe(true);
    expect(errors).toContain("projeto_descricao_curta: Informe uma descrição curta.");
    expect(errors).toContain("processo_titulo: O título deve ter ao menos 5 caracteres.");
  });

  it("descrição do projeto e do processo são distinguidas no prefixo", () => {
    expect(errorsOf({ projeto_descricao: "<b>oi</b>" })).toEqual([
      "projeto_descricao: HTML não é permitido. Use a formatação Markdown.",
    ]);
    expect(errorsOf({ processo_descricao: "<b>oi</b>" })).toEqual([
      "processo_descricao: HTML não é permitido. Use a formatação Markdown.",
    ]);
  });

  it("tag curta demais aponta a coluna da tag", () => {
    const [error] = errorsOf({ tags_habilidades_desejadas: "a" });
    expect(error).toMatch(/^tags_habilidades_desejadas: /);
  });

  it("linha inválida guarda projeto, título e origem para a prévia", () => {
    const result = run({ processo_prazo: "indeterminado", origem_assunto: " Assunto " }, 9);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.row).toMatchObject({
      line: 9,
      projectName: "PET Formação de Professores",
      title: "Seleção de alunos 2027",
      origin: { subject: "Assunto", date: null },
    });
  });
});

describe("normalizeKey", () => {
  it("ignora caixa, acentos e espaços extras", () => {
    expect(normalizeKey("  PET  Formação ")).toBe(normalizeKey("pet formacao"));
    expect(normalizeKey("  PET  Formação ")).toBe("pet formacao");
  });
});

describe("IMPORT_COLUMNS", () => {
  it("tem chaves únicas e cada campo aponta para um escopo", () => {
    const keys = IMPORT_COLUMNS.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const c of IMPORT_COLUMNS) expect(c.field === null).toBe(c.scope === "origin");
  });
});
