import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { UNCLAIMED_NOTICE } from "../src/lib/import/messages";
import { addProjectMember, brDay, clearOpportunities, closeTestDb, importCsv, insertProcess, loginAs } from "./helpers";

test.beforeEach(clearOpportunities);
test.afterAll(closeTestDb);

const DAY_MS = 24 * 3_600_000;

test("admin baixa o contrato, confere a prévia e publica os processos válidos", async ({ page }) => {
  const suffix = randomUUID().slice(0, 6);
  const existing = `Laboratório existente ${suffix}`;
  await insertProcess({
    title: "Bolsa já publicada",
    externalUrl: "https://unifei.edu.br/edital-existente.pdf",
    // Meio-dia em São Paulo do dia `brDay(20)`: o mesmo dia de prazo que a linha do arquivo.
    deadlineAt: new Date(`${new Date(Date.now() + 20 * DAY_MS).toISOString().slice(0, 10)}T15:00:00Z`),
    project: { name: existing },
  });
  await loginAs(page, "admin@unifei.edu.br", "Admin");

  await page.goto("/admin");
  await page.getByRole("link", { name: "Importar processos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Importar processos" })).toBeVisible();

  const [model] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar modelo (CSV)" }).click(),
  ]);
  expect(model.suggestedFilename()).toBe("modelo-importacao.csv");
  const [instructions] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar instruções para a IA" }).click(),
  ]);
  expect(instructions.suggestedFilename()).toBe("instrucoes-ia.md");

  const project = `PET importado ${suffix}`;
  await page.getByLabel("Planilha CSV").setInputFiles({
    name: "vagas.csv",
    mimeType: "text/csv",
    buffer: importCsv([
      { projeto_nome: project, processo_titulo: `Seleção PET ${suffix}` },
      { projeto_nome: project, processo_titulo: "Linha com prazo em texto", processo_prazo: "indeterminado" },
      {
        projeto_nome: existing,
        processo_titulo: "Bolsa já publicada",
        processo_link_edital: "https://unifei.edu.br/edital-existente.pdf",
        processo_prazo: brDay(20),
      },
    ]),
  });
  await page.getByRole("button", { name: "Conferir arquivo" }).click();

  await expect(page.getByRole("heading", { name: "Prévia" })).toBeVisible();
  await expect(
    page.getByText("1 processo pronto em 1 projeto, 1 novo · 1 duplicado · 1 com erro").first(),
  ).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByText("Novo projeto")).toBeVisible();
  await expect(table.getByText("Duplicado")).toBeVisible();
  await expect(table.getByText("Processo já publicado no Vértice.")).toBeVisible();
  await expect(table.getByText("Erro", { exact: true })).toBeVisible();
  await expect(table.getByText("processo_prazo: Data inválida.")).toBeVisible();

  await page.getByRole("button", { name: "Publicar 1 processo" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Os projetos ficam sem responsável")).toBeVisible();
  await dialog.getByRole("button", { name: "Confirmar e publicar" }).click();

  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await page.getByRole("link", { name: `Seleção PET ${suffix}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Seleção PET ${suffix}` })).toBeVisible();
  await expect(page.getByText(UNCLAIMED_NOTICE)).toBeVisible();

  await page.getByRole("link", { name: project }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: project })).toBeVisible();
  await expect(page.getByText(UNCLAIMED_NOTICE)).toBeVisible();
});

test("sem link e sem prazo: inscrições contínuas pelo contato, que só aparece a quem entrou (D69)", async ({
  page,
}) => {
  const suffix = randomUUID().slice(0, 6);
  const project = `Empresa Júnior ${suffix}`;
  const title = `Processo contínuo ${suffix}`;
  const email = `aluno.${suffix}@unifei.edu.br`;
  await loginAs(page, "admin@unifei.edu.br", "Admin");
  await page.goto("/admin/importar");
  await page.getByLabel("Planilha CSV").setInputFiles({
    name: "vagas.csv",
    mimeType: "text/csv",
    buffer: importCsv([
      {
        projeto_nome: project,
        projeto_email_contato: email,
        processo_titulo: title,
        processo_link_edital: "",
        processo_prazo: "",
      },
    ]),
  });
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  const table = page.getByRole("table");
  await expect(table.getByText("Contínuo", { exact: true })).toBeVisible();
  await expect(table.getByText("Sem prazo: inscrições contínuas, fica aberto até ser encerrado.")).toBeVisible();
  await expect(table.getByText("Sem link: inscrição pelo contato do projeto.")).toBeVisible();
  await page.getByRole("button", { name: "Publicar 1 processo" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirmar e publicar" }).click();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  const processPath = await page.getByRole("link", { name: title }).getAttribute("href");

  // Sem sessão: o processo está aberto, mas o e-mail não chega ao HTML.
  await page.context().clearCookies();
  await page.goto(processPath!);
  const inscricao = page.getByRole("complementary", { name: "Inscrição" });
  await expect(inscricao.getByText("Inscrições contínuas", { exact: true })).toBeVisible();
  await expect(inscricao.getByRole("heading", { name: "Inscrição pelo contato do projeto" })).toBeVisible();
  await expect(inscricao.getByText("As instruções estão na descrição.")).toBeVisible();
  await expect(inscricao.getByRole("link", { name: "Entre com sua conta UNIFEI para ver o contato" })).toHaveAttribute(
    "href",
    `/entrar?next=${encodeURIComponent(processPath!)}`,
  );
  await expect(inscricao.getByRole("link", { name: "Acessar edital" })).toHaveCount(0);
  expect(await page.content()).not.toContain(email);

  await page.getByRole("link", { name: project }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: project })).toBeVisible();
  await expect(page.getByRole("link", { name: "Entre com sua conta UNIFEI para ver o contato" })).toBeVisible();
  expect(await page.content()).not.toContain(email);
  const projectPath = new URL(page.url()).pathname;

  // Com sessão, o contato aparece nas duas páginas.
  await loginAs(page, "aluno.contato@unifei.edu.br", "Aluno");
  await page.goto(processPath!);
  await expect(
    page.getByRole("complementary", { name: "Inscrição" }).getByRole("link", { name: email }),
  ).toHaveAttribute("href", `mailto:${email}`);
  await page.goto(projectPath);
  await expect(page.getByRole("link", { name: email })).toBeVisible();
});

test("projeto com responsável não mostra o aviso de importado", async ({ page }) => {
  const { project, opportunity } = await insertProcess({ title: "Processo com dono" });
  await loginAs(page, "dono.importar@unifei.edu.br", "Dono");
  await addProjectMember(project.id, "dono.importar@unifei.edu.br", "OWNER");
  await page.goto(`/processo/${opportunity.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: "Processo com dono" })).toBeVisible();
  await expect(page.getByText(UNCLAIMED_NOTICE)).toHaveCount(0);
  await page.goto(`/projeto/${project.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: project.name })).toBeVisible();
  await expect(page.getByText(UNCLAIMED_NOTICE)).toHaveCount(0);
});

test("trocar de arquivo descarta a prévia anterior", async ({ page }) => {
  await loginAs(page, "admin@unifei.edu.br", "Admin");
  await page.goto("/admin/importar");
  const input = page.getByLabel("Planilha CSV");
  await input.setInputFiles({ name: "a.csv", mimeType: "text/csv", buffer: importCsv([{}]) });
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  await expect(page.getByRole("heading", { name: "Prévia" })).toBeVisible();
  await input.setInputFiles({ name: "b.csv", mimeType: "text/csv", buffer: importCsv([{}, {}]) });
  await expect(page.getByRole("heading", { name: "Prévia" })).toHaveCount(0);
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("resposta da prévia do arquivo anterior é descartada se o arquivo muda no meio", async ({ page }) => {
  await loginAs(page, "admin@unifei.edu.br", "Admin");
  await page.goto("/admin/importar");
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/admin/importar", async (route) => {
    await held;
    await route.continue();
  });
  const input = page.getByLabel("Planilha CSV");
  await input.setInputFiles({ name: "a.csv", mimeType: "text/csv", buffer: importCsv([{}, {}, {}]) });
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  await input.setInputFiles({ name: "b.csv", mimeType: "text/csv", buffer: importCsv([{}]) });
  const response = page.waitForResponse("**/api/admin/importar");
  release();
  await response;
  await expect(page.getByRole("heading", { name: "Prévia" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Publicar/ })).toHaveCount(0);
});

test("arquivo com ponto e vírgula mostra o erro do arquivo", async ({ page }) => {
  await loginAs(page, "admin@unifei.edu.br", "Admin");
  await page.goto("/admin/importar");
  await page.getByLabel("Planilha CSV").setInputFiles({
    name: "excel.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("projeto_nome;processo_titulo\nA;B\n"),
  });
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  // O anunciador de rotas do Next também é um `alert`: filtra pelo texto.
  await expect(page.getByRole("alert").filter({ hasText: "Use vírgula como separador." })).toBeVisible();
});

test("usuário comum recebe 404 em /admin/importar", async ({ page }) => {
  await loginAs(page, "aluno.importar@unifei.edu.br", "Aluno");
  const res = await page.goto("/admin/importar");
  expect(res?.status()).toBe(404);
});
