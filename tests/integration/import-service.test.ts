import { eq, inArray } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import {
  auditLogs,
  courses,
  opportunities,
  opportunityTags,
  projectMembers,
  projects,
  searchDocuments,
} from "@/db/schema";
import { runSeed } from "@/db/seed";
import { NotFoundError } from "@/lib/auth/errors";
import { IMPORT_COLUMN_KEYS } from "@/lib/import/columns";
import {
  CONTACT_STRIPPED_WARNING,
  DUPLICATE_IN_DB,
  duplicateInFile,
  HIDDEN_PROJECT,
  NO_DEADLINE_WARNING,
  NO_LINK_WARNING,
  OWNED_PROJECT,
  PAST_DEADLINE_WARNING,
  projectDiffers,
  staleRollingWarning,
} from "@/lib/import/messages";
import { type ImportFile, previewImport, publishImport } from "@/lib/import/service";
import { tagCreationLimiter } from "@/lib/security/rate-limit";
import { deadlineFromDay, todayInSaoPaulo } from "@/lib/time";
import { resetDb } from "../helpers/db";
import { addMember, mkOpportunity, mkProject, mkUser } from "../helpers/fixtures";

beforeEach(async () => {
  await resetDb();
  await runSeed();
  tagCreationLimiter.reset();
});

/** Dia `days` depois de hoje (São Paulo), em DD/MM/AAAA e em AAAA-MM-DD. */
function day(days: number) {
  const iso = new Date(Date.parse(`${todayInSaoPaulo()}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const [y, m, d] = iso.split("-");
  return { br: `${d}/${m}/${y}`, iso };
}

const BASE: Record<string, string> = {
  projeto_nome: "PET Formação de Professores",
  projeto_categoria: "PET",
  projeto_descricao_curta: "Programa de Educação Tutorial.",
  projeto_email_contato: "pet@unifei.edu.br",
  processo_titulo: "Seleção de alunos 2027",
  processo_descricao: "Processo seletivo de alunos.",
  processo_prazo: day(14).br,
  processo_link_edital: "https://bit.ly/PETUnifei",
};

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

function csvFile(rows: Array<Record<string, string>>, name = "vagas.csv"): ImportFile {
  const lines = [IMPORT_COLUMN_KEYS.join(",")];
  for (const row of rows) {
    const values = { ...BASE, ...row };
    lines.push(IMPORT_COLUMN_KEYS.map((k) => cell(values[k] ?? "")).join(","));
  }
  const text = `${lines.join("\n")}\n`;
  return { name, text, bytes: Buffer.byteLength(text) };
}

const admin = () => mkUser("admin@unifei.edu.br", { systemRole: "SYSTEM_ADMIN" });

async function publishOk(user: Awaited<ReturnType<typeof admin>>, file: ImportFile) {
  const result = await publishImport(user, file);
  if (!result.ok) throw new Error(result.message);
  return result;
}

describe("previewImport", () => {
  it("classifica as linhas sem gravar nada", async () => {
    const user = await admin();
    const owned = await mkProject({ name: "Laboratório Dono" });
    const existing = await mkProject({ name: "Laboratório Sem Dono" });
    await addMember(owned.id, (await mkUser("dono@unifei.edu.br")).id, "OWNER");
    await mkOpportunity(existing.id, {
      title: "Bolsista 2027",
      externalUrl: "https://unifei.edu.br/edital",
      deadlineAt: deadlineFromDay(day(14).iso),
    });
    const before = {
      projects: (await db.select().from(projects)).length,
      opps: (await db.select().from(opportunities)).length,
    };

    const result = await previewImport(
      user,
      csvFile([
        {},
        {
          projeto_nome: "Laboratório Sem Dono",
          processo_titulo: "Bolsista 2027",
          processo_link_edital: "https://unifei.edu.br/edital",
        },
        { projeto_nome: "Laboratório Sem Dono", processo_titulo: "Voluntário 2027" },
        { projeto_nome: "Laboratório Dono" },
        { processo_prazo: "indeterminado" },
      ]),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.rows.map((r) => [r.line, r.status])).toEqual([
      [2, "NEW_PROJECT"],
      [3, "DUPLICATE"],
      [4, "EXISTING_PROJECT"],
      [5, "ERROR"],
      [6, "ERROR"],
    ]);
    expect(result.report.rows[1].messages).toEqual([DUPLICATE_IN_DB]);
    expect(result.report.rows[3].messages).toEqual([OWNED_PROJECT]);
    expect(result.report.rows[4].messages).toEqual(["processo_prazo: Data inválida."]);
    expect(result.report.summary).toEqual({ ready: 2, projects: 2, newProjects: 1, duplicates: 1, errors: 2 });
    expect((await db.select().from(projects)).length).toBe(before.projects);
    expect((await db.select().from(opportunities)).length).toBe(before.opps);
  });

  it("erro de arquivo volta como mensagem única", async () => {
    const user = await admin();
    const text = "projeto_nome;processo_titulo\nA;B\n";
    expect(await previewImport(user, { name: "x.csv", text, bytes: text.length })).toEqual({
      ok: false,
      message: "Use vírgula como separador.",
    });
  });

  it("usuário comum recebe NotFoundError e a tentativa é auditada", async () => {
    const user = await mkUser("aluno@unifei.edu.br");
    await expect(previewImport(user, csvFile([{}]))).rejects.toBeInstanceOf(NotFoundError);
    await expect(publishImport(user, csvFile([{}]))).rejects.toBeInstanceOf(NotFoundError);
    const denied = await db.select().from(auditLogs).where(eq(auditLogs.action, "ADMIN_ACCESS_DENIED"));
    expect(denied).toHaveLength(2);
    expect(await db.select().from(opportunities)).toHaveLength(0);
  });
});

describe("publishImport", () => {
  it("cria projeto sem dono, marcado como importado, e processo só com link do edital", async () => {
    const user = await admin();
    const result = await publishOk(
      user,
      csvFile([
        { processo_cursos: "FIS;MAT", tags_tema: "Ensino;Formação de professores", origem_assunto: "Edital PET" },
      ]),
    );

    expect(result.published).toHaveLength(1);
    const [opp] = await db.select().from(opportunities);
    expect(result.published[0]).toEqual({ line: 2, slug: opp.slug, title: "Seleção de alunos 2027" });
    expect(opp).toMatchObject({
      externalUrl: "https://bit.ly/PETUnifei",
      internalSelectionEnabled: false,
      deadlineAt: deadlineFromDay(day(14).iso),
    });
    const courseRows = await db
      .select()
      .from(courses)
      .where(inArray(courses.code, ["FIS", "MAT"]));
    expect([...opp.targetCourseIds].sort()).toEqual(courseRows.map((c) => c.id).sort());
    expect(await db.select().from(opportunityTags).where(eq(opportunityTags.opportunityId, opp.id))).toHaveLength(2);
    expect(await db.select().from(searchDocuments).where(eq(searchDocuments.opportunityId, opp.id))).toHaveLength(1);

    const [project] = await db.select().from(projects).where(eq(projects.id, opp.projectId));
    expect(project).toMatchObject({ name: "PET Formação de Professores", category: "PET", importedByUserId: user.id });
    expect(project.importedAt).toBeInstanceOf(Date);
    expect(await db.select().from(projectMembers).where(eq(projectMembers.projectId, project.id))).toHaveLength(0);

    const [summary] = await db.select().from(auditLogs).where(eq(auditLogs.action, "PROCESSES_IMPORTED"));
    expect(summary.metadata).toMatchObject({
      fileName: "vagas.csv",
      rows: [{ line: 2, origin: { subject: "Edital PET", date: null }, projectId: project.id, opportunityId: opp.id }],
    });
    const created = await db.select().from(auditLogs).where(eq(auditLogs.action, "PROJECT_IMPORTED"));
    expect(created.map((a) => a.targetId)).toEqual([project.id]);
  });

  it("agrupa linhas do mesmo projeto, ignorando caixa e acentos", async () => {
    const user = await admin();
    await publishOk(
      user,
      csvFile([
        { projeto_nome: "PET Formação" },
        {
          projeto_nome: "pet formacao",
          processo_titulo: "Outra seleção 2027",
          projeto_descricao_curta: "Outro texto.",
        },
      ]),
    );
    const rows = await db.select().from(projects);
    expect(rows).toHaveLength(1);
    expect(rows[0].shortDescription).toBe("Programa de Educação Tutorial.");
    expect(await db.select().from(opportunities)).toHaveLength(2);
  });

  it("avisa quando os dados do projeto diferem da linha base", async () => {
    const user = await admin();
    const result = await previewImport(
      user,
      csvFile([{}, { processo_titulo: "Outra seleção 2027", projeto_descricao_curta: "Outro texto." }]),
    );
    expect(result.ok && result.report.rows[1].messages).toEqual([projectDiffers(2)]);
  });

  it("com a 1ª linha do grupo inválida, o projeto vem da 1ª linha válida", async () => {
    const user = await admin();
    const result = await publishOk(
      user,
      csvFile([
        { processo_prazo: "indeterminado", projeto_descricao_curta: "Texto da linha ruim." },
        { processo_titulo: "Seleção válida 2027", projeto_descricao_curta: "Texto da linha boa." },
        { processo_titulo: "Mais uma 2027", projeto_descricao_curta: "Diferente." },
      ]),
    );
    const [project] = await db.select().from(projects);
    expect(project.shortDescription).toBe("Texto da linha boa.");
    expect(result.report.rows[2].messages).toEqual([projectDiffers(3)]);
  });

  it("anexa a projeto existente sem dono sem alterar os dados dele", async () => {
    const user = await admin();
    const existing = await mkProject({ name: "PET Formação de Professores" });
    const result = await publishOk(user, csvFile([{ projeto_descricao_curta: "Não deve sobrescrever." }]));
    expect(result.report.rows[0].status).toBe("EXISTING_PROJECT");
    const [project] = await db.select().from(projects);
    expect(project).toMatchObject({ id: existing.id, shortDescription: existing.shortDescription, importedAt: null });
    const [opp] = await db.select().from(opportunities);
    expect(opp.projectId).toBe(existing.id);
  });

  it("recusa projeto com dono, mesmo havendo homônimo sem dono", async () => {
    const user = await admin();
    const owned = await mkProject({ name: "PET Formação de Professores" });
    await mkProject({ name: "PET Formação de Professores" });
    await addMember(owned.id, (await mkUser("dono@unifei.edu.br")).id, "OWNER");
    const result = await publishOk(user, csvFile([{}]));
    expect(result.report.rows[0]).toMatchObject({ status: "ERROR", messages: [OWNED_PROJECT] });
    expect(result.published).toEqual([]);
    expect(await db.select().from(opportunities)).toHaveLength(0);
  });

  it("anexa ao homônimo sem dono mais antigo", async () => {
    const user = await admin();
    const older = await mkProject({ name: "PET Formação de Professores" });
    const newer = await mkProject({ name: "PET Formação de Professores" });
    await db
      .update(projects)
      .set({ createdAt: new Date("2026-01-01T00:00:00Z") })
      .where(eq(projects.id, older.id));
    await db
      .update(projects)
      .set({ createdAt: new Date("2026-06-01T00:00:00Z") })
      .where(eq(projects.id, newer.id));
    await publishOk(user, csvFile([{}]));
    const [opp] = await db.select().from(opportunities);
    expect(opp.projectId).toBe(older.id);
  });

  it("recusa homônimo sem dono oculto ou arquivado", async () => {
    const user = await admin();
    await mkProject({ name: "PET Formação de Professores", status: "SUSPENDED" });
    const result = await publishOk(user, csvFile([{}]));
    expect(result.report.rows[0]).toMatchObject({ status: "ERROR", messages: [HIDDEN_PROJECT] });
    expect(await db.select().from(opportunities)).toHaveLength(0);
  });

  it("sem link, sem prazo e prazo vencido entram, com aviso na prévia (D69)", async () => {
    const user = await admin();
    const file = csvFile([
      { processo_titulo: "Pelo contato 2027", processo_link_edital: "" },
      { processo_titulo: "Contínuo 2027", processo_prazo: "" },
      { processo_titulo: "Histórico 2026", processo_prazo: day(-30).br },
    ]);
    const preview = await previewImport(user, file);
    expect(preview.ok && preview.report.rows.map((r) => [r.status, r.deadline, r.messages])).toEqual([
      ["NEW_PROJECT", day(14).iso, [NO_LINK_WARNING]],
      ["NEW_PROJECT", null, [NO_DEADLINE_WARNING]],
      ["NEW_PROJECT", day(-30).iso, [PAST_DEADLINE_WARNING]],
    ]);
    expect(preview.ok && preview.report.summary.ready).toBe(3);

    await publishOk(user, file);
    const rows = await db
      .select({
        title: opportunities.title,
        externalUrl: opportunities.externalUrl,
        applyByContact: opportunities.applyByContact,
        deadlineAt: opportunities.deadlineAt,
      })
      .from(opportunities)
      .orderBy(opportunities.title);
    expect(rows).toEqual([
      { title: "Contínuo 2027", externalUrl: "https://bit.ly/PETUnifei", applyByContact: false, deadlineAt: null },
      {
        title: "Histórico 2026",
        externalUrl: "https://bit.ly/PETUnifei",
        applyByContact: false,
        deadlineAt: deadlineFromDay(day(-30).iso),
      },
      { title: "Pelo contato 2027", externalUrl: null, applyByContact: true, deadlineAt: deadlineFromDay(day(14).iso) },
    ]);
  });

  it("avisa quando tirou e-mail ou telefone da descrição, que ficariam públicos (D69)", async () => {
    const user = await admin();
    const preview = await previewImport(
      user,
      csvFile([
        { processo_descricao: "Mande mensagem no WhatsApp (35) 98871-2364." },
        { projeto_nome: "Outro projeto", projeto_descricao: "Fale com fulano@gmail.com." },
        { projeto_nome: "Terceiro projeto" },
      ]),
    );
    expect(preview.ok && preview.report.rows.map((r) => r.messages)).toEqual([
      [CONTACT_STRIPPED_WARNING],
      [CONTACT_STRIPPED_WARNING],
      [],
    ]);
  });

  it("projeto novo pega o e-mail de contato da primeira linha do grupo que tiver um (D69)", async () => {
    const user = await admin();
    const result = await publishOk(
      user,
      csvFile([
        { projeto_email_contato: "" },
        { processo_titulo: "Segunda seleção 2027", projeto_email_contato: "equipe@unifei.edu.br" },
      ]),
    );
    const [project] = await db.select().from(projects);
    expect(project.contactEmail).toBe("equipe@unifei.edu.br");
    expect(result.report.rows.map((r) => r.messages)).toEqual([[], []]);
  });

  it("projeto sem e-mail em nenhuma linha fica sem contato", async () => {
    const user = await admin();
    await publishOk(user, csvFile([{ projeto_email_contato: "" }]));
    const [project] = await db.select().from(projects);
    expect(project.contactEmail).toBeNull();
  });

  it("sem prazo e comunicado de mais de 90 dias entra encerrado na data do comunicado (D69)", async () => {
    const user = await admin();
    const file = csvFile([
      { processo_titulo: "Antigo sem prazo", processo_prazo: "", origem_data: day(-91).br },
      { processo_titulo: "Recente sem prazo", processo_prazo: "", origem_data: day(-90).br },
      { processo_titulo: "Sem data de origem", processo_prazo: "" },
    ]);
    const preview = await previewImport(user, file);
    expect(preview.ok && preview.report.rows.map((r) => r.messages)).toEqual([
      [staleRollingWarning(day(-91).br)],
      [NO_DEADLINE_WARNING],
      [NO_DEADLINE_WARNING],
    ]);
    await publishOk(user, file);
    const rows = await db
      .select({ title: opportunities.title, status: opportunities.status, closedAt: opportunities.closedAt })
      .from(opportunities)
      .orderBy(opportunities.title);
    expect(rows).toEqual([
      { title: "Antigo sem prazo", status: "CLOSED", closedAt: deadlineFromDay(day(-91).iso) },
      { title: "Recente sem prazo", status: "OPEN", closedAt: null },
      { title: "Sem data de origem", status: "OPEN", closedAt: null },
    ]);
  });

  it("reimportar contínuo sem link é duplicata, no arquivo e no banco", async () => {
    const user = await admin();
    const row = { processo_link_edital: "", processo_prazo: "" };
    const first = await publishOk(user, csvFile([row, row]));
    expect(first.report.rows.map((r) => r.status)).toEqual(["NEW_PROJECT", "DUPLICATE"]);
    const again = await publishOk(user, csvFile([row]));
    expect(again.report.rows[0]).toMatchObject({ status: "DUPLICATE", messages: [DUPLICATE_IN_DB] });
    expect(await db.select().from(opportunities)).toHaveLength(1);
  });

  it("reimportar o mesmo arquivo não publica nada", async () => {
    const user = await admin();
    const file = csvFile([{}, { projeto_nome: "Equipe Baja", projeto_categoria: "PROJETO_ESPECIAL" }]);
    await publishOk(user, file);
    const again = await publishOk(user, file);
    expect(again.report.summary.ready).toBe(0);
    expect(again.report.rows.map((r) => r.status)).toEqual(["DUPLICATE", "DUPLICATE"]);
    expect(again.published).toEqual([]);
    expect(await db.select().from(opportunities)).toHaveLength(2);
    expect(await db.select().from(projects)).toHaveLength(2);
  });

  it("mesmo título e link com prazo diferente é outro processo", async () => {
    const user = await admin();
    await publishOk(user, csvFile([{}]));
    await publishOk(user, csvFile([{ processo_prazo: day(30).br }]));
    expect(await db.select().from(opportunities)).toHaveLength(2);
  });

  it("várias vagas do mesmo edital (mesmo link, títulos diferentes) entram todas", async () => {
    const user = await admin();
    const result = await publishOk(
      user,
      csvFile([
        { processo_titulo: "Vaga Física 2027" },
        { processo_titulo: "Vaga Matemática 2027" },
        { processo_titulo: "Vaga Química 2027" },
      ]),
    );
    expect(result.published).toHaveLength(3);
  });

  it("linha repetida no arquivo é ignorada como duplicada", async () => {
    const user = await admin();
    const result = await publishOk(user, csvFile([{}, { processo_titulo: "seleção de alunos 2027" }]));
    expect(result.report.rows[1]).toMatchObject({ status: "DUPLICATE", messages: [duplicateInFile(2)] });
    expect(await db.select().from(opportunities)).toHaveLength(1);
  });

  it("muitas tags novas não esbarram no limite por hora", async () => {
    const user = await admin();
    const tags = (p: string) => Array.from({ length: 10 }, (_, i) => `${p} nova ${i}`).join(";");
    const result = await publishOk(
      user,
      csvFile([
        { tags_tema: tags("Tema A"), tags_habilidades_desejadas: tags("Hab A") },
        {
          processo_titulo: "Outra seleção 2027",
          tags_tema: tags("Tema B"),
          tags_habilidades_desenvolvidas: tags("Hab B"),
        },
      ]),
    );
    expect(result.published).toHaveLength(2);
  });

  it("revalida na publicação: projeto que ganhou dono depois da prévia é recusado", async () => {
    const user = await admin();
    const existing = await mkProject({ name: "PET Formação de Professores" });
    const file = csvFile([{}]);
    const preview = await previewImport(user, file);
    expect(preview.ok && preview.report.rows[0].status).toBe("EXISTING_PROJECT");
    await addMember(existing.id, (await mkUser("dono@unifei.edu.br")).id, "OWNER");
    const result = await publishOk(user, file);
    expect(result.report.rows[0]).toMatchObject({ status: "ERROR", messages: [OWNED_PROJECT] });
    expect(await db.select().from(opportunities)).toHaveLength(0);
  });

  it("duas publicações simultâneas do mesmo arquivo não duplicam", async () => {
    const user = await admin();
    const file = csvFile([{}, { projeto_nome: "Equipe Baja", projeto_categoria: "PROJETO_ESPECIAL" }]);
    await Promise.all([publishImport(user, file), publishImport(user, file)]);
    expect(await db.select().from(projects)).toHaveLength(2);
    expect(await db.select().from(opportunities)).toHaveLength(2);
  });
});
