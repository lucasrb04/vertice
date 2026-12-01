import { expect, test } from "@playwright/test";
import {
  clearOpportunities,
  closeTestDb,
  expectNoAxeViolations,
  importCsv,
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
      buffer: importCsv([{}, { processo_titulo: "Sem prazo", processo_prazo: "" }]),
    });
    await page.getByRole("button", { name: "Conferir arquivo" }).click();
    await expect(page.getByRole("button", { name: "Publicar 1 processo" })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}
