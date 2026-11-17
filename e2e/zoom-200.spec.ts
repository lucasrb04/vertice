import { expect, test } from "@playwright/test";
import { clearOpportunities, closeTestDb, MAIN_PAGES, mainAction, openMainPage } from "./helpers";

test.beforeEach(clearOpportunities);
test.afterAll(closeTestDb);

// 1280 × 800 com zoom de 200% equivale a uma janela de 640 × 400 px CSS; a altura não muda a largura do layout.
test.use({ viewport: { width: 640, height: 800 } });

/** Critério (a) da V3: a 200% nenhuma página principal cria rolagem horizontal nem tira de alcance o título e a ação. */
for (const which of MAIN_PAGES) {
  test(`${which}: sem rolagem horizontal a 200%`, async ({ page }) => {
    await openMainPage(page, which);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth, which).toBeLessThanOrEqual(clientWidth);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeInViewport();
    await expect(page.getByRole("navigation", { name: "Principal" })).toBeVisible();
    // A ação principal cabe na largura: rolando até ela, aparece inteira.
    const action = mainAction(page, which);
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeInViewport({ ratio: 1 });
  });
}
