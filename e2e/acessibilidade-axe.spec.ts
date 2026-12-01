import { expect, test } from "@playwright/test";
import {
  clearOpportunities,
  closeTestDb,
  daysFromNow,
  expectNoAxeViolations,
  importCsv,
  insertProcess,
  loginAs,
  MAIN_PAGES,
  openMainPage,
} from "./helpers";

test.beforeEach(clearOpportunities);
test.afterAll(closeTestDb);

/** Critério (c) da V3: o axe-core roda nas sete páginas principais, nos dois modos de cor (D53). */
for (const which of MAIN_PAGES) {
  test(`${which}: sem violações do axe-core`, async ({ page }) => {
    await openMainPage(page, which);
    await expectNoAxeViolations(page);
  });

  test(`${which}: sem violações do axe-core no alto contraste`, async ({ page }) => {
    await openMainPage(page, which);
    await page.context().addCookies([{ name: "vertice-contrast", value: "high", url: page.url() }]);
    await page.reload();
    await expectNoAxeViolations(page);
  });
}

/** "Explorar todos" e o convite da lista de abertos (D70), com aberto e encerrado. */
for (const contrast of [false, true]) {
  for (const path of ["/", "/?situacao=todos"]) {
    test(`${path} com encerrados: sem violações do axe-core${contrast ? " no alto contraste" : ""}`, async ({
      page,
    }) => {
      await insertProcess({ title: "Aberto", project: { category: "PET" } });
      await insertProcess({ title: "Encerrado", deadlineAt: daysFromNow(-4), project: { category: "EXTENSION" } });
      await page.goto(path);
      if (contrast) {
        await page.context().addCookies([{ name: "vertice-contrast", value: "high", url: page.url() }]);
        await page.reload();
      }
      await expect(page.getByRole("main").locator("article")).not.toHaveCount(0);
      await expectNoAxeViolations(page);
    });
  }
}

/** Importação do admin (D68), com a prévia aberta: tabela, selos e o botão de publicar. */
for (const contrast of [false, true]) {
  test(`/admin/importar com prévia: sem violações do axe-core${contrast ? " no alto contraste" : ""}`, async ({
    page,
  }) => {
    await loginAs(page, "admin@unifei.edu.br", "Admin");
    await page.goto("/admin/importar");
    if (contrast) {
      await page.context().addCookies([{ name: "vertice-contrast", value: "high", url: page.url() }]);
      await page.reload();
    }
    await page.getByLabel("Planilha CSV").setInputFiles({
      name: "vagas.csv",
      mimeType: "text/csv",
      // Uma linha com erro e uma contínua pelo contato (D69): selos, avisos e a coluna "Contínuo".
      buffer: importCsv([
        {},
        { processo_titulo: "Prazo em texto", processo_prazo: "indeterminado" },
        { processo_titulo: "Contínuo pelo contato", processo_prazo: "", processo_link_edital: "" },
      ]),
    });
    await page.getByRole("button", { name: "Conferir arquivo" }).click();
    await expect(page.getByRole("button", { name: "Publicar 2 processos" })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}
