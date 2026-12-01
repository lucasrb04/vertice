import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSES } from "@/db/seed-data";
import { CATEGORY_CODES, IMPORT_COLUMNS, SCHOLARSHIP_CODES } from "@/lib/import/columns";
import { readImportFile } from "@/lib/import/read-file";
import { validateRow } from "@/lib/import/rows";
import { buildAiInstructions, buildTemplateCsv } from "@/lib/import/template";

const keys = IMPORT_COLUMNS.map((c) => c.key);
const required = IMPORT_COLUMNS.filter((c) => c.required).map((c) => c.key);

describe("buildTemplateCsv", () => {
  it("o cabeçalho é exatamente o das colunas do contrato", () => {
    expect(buildTemplateCsv().split("\n")[0]).toBe(keys.join(","));
  });

  it("a linha de exemplo passa na própria validação", () => {
    const text = buildTemplateCsv();
    const file = readImportFile(text, { bytes: text.length, knownColumns: keys, requiredColumns: required });
    expect(file.ok).toBe(true);
    if (!file.ok) return;
    expect(file.rows).toHaveLength(1);
    const courseIdByCode = new Map([
      ["FIS", "11111111-1111-4111-8111-111111111111"],
      ["MAT", "22222222-2222-4222-8222-222222222222"],
    ]);
    const result = validateRow(file.rows[0], { today: "2026-12-01", courseIdByCode });
    expect(result.ok ? [] : result.row.errors).toEqual([]);
  });

  it("é igual ao modelo versionado em docs/importacao", () => {
    expect(buildTemplateCsv()).toBe(readFileSync("docs/importacao/modelo-importacao.csv", "utf8"));
  });
});

describe("buildAiInstructions", () => {
  const text = buildAiInstructions(COURSES);

  it("cita todas as colunas, categorias, tipos de bolsa e cursos", () => {
    for (const key of keys) expect(text).toContain(`\`${key}\``);
    for (const code of Object.keys(CATEGORY_CODES)) expect(text).toContain(`\`${code}\``);
    for (const code of Object.keys(SCHOLARSHIP_CODES)) expect(text).toContain(`\`${code}\``);
    for (const course of COURSES) expect(text).toContain(`| \`${course.code}\` | ${course.name} |`);
  });

  it("traz as regras de não inventar e do remetente de divulgação", () => {
    expect(text).toContain("Nunca invente dados.");
    expect(text).toContain("`divulgacao@unifei.edu.br`");
  });

  it("ensina a deixar link e prazo vazios e cita o remetente do sistema (D69)", () => {
    expect(text).toContain("`sistemas@mail.unifei.edu.br`");
    expect(text).toContain("deixe `processo_prazo` **vazio**");
    expect(text).toContain("inscrição pelo contato do");
    expect(text).not.toContain("não inclua processos cujo prazo");
  });

  it("é igual às instruções versionadas em docs/importacao", () => {
    expect(text).toBe(readFileSync("docs/importacao/instrucoes-ia.md", "utf8"));
  });
});
