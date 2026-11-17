import { test } from "@playwright/test";
import { clearOpportunities, closeTestDb, expectNoAxeViolations, MAIN_PAGES, openMainPage } from "./helpers";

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
