import { expect, type Page, test } from "@playwright/test";
import { clearOpportunities, closeTestDb, insertProcess } from "./helpers";

test.beforeEach(clearOpportunities);
test.afterAll(closeTestDb);

const BLACK = "rgb(0, 0, 0)";
const CREAM = "rgb(245, 242, 236)";
const IPE = "rgb(244, 191, 58)";

const toggle = (page: Page) => page.getByRole("button", { name: "Alto contraste" });
const html = (page: Page) => page.locator("html");
const bodyBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const contrastCookie = async (page: Page) =>
  (await page.context().cookies()).find((c) => c.name === "vertice-contrast")?.value;

test("o botão liga o modo, que persiste ao recarregar e já abre assim nas outras páginas", async ({ page }) => {
  const { opportunity } = await insertProcess({ title: "Processo do contraste" });
  await page.goto("/");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  expect(await bodyBackground(page)).toBe(CREAM);

  await toggle(page).click();
  await expect(html(page)).toHaveAttribute("data-contrast", "high");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  expect(await bodyBackground(page)).toBe(BLACK);
  // Controles nativos (calendário, rolagem) no esquema escuro, para não sumirem no fundo preto.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("dark");
  expect(await contrastCookie(page)).toBe("high");

  // O servidor já manda o HTML no modo (sem piscar).
  expect(await (await page.request.get("/")).text()).toContain('data-contrast="high"');
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-contrast", "high");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");

  for (const path of [`/processo/${opportunity.slug}`, "/entrar", "/privacidade"]) {
    await page.goto(path);
    await expect(html(page), path).toHaveAttribute("data-contrast", "high");
    await expect(toggle(page), path).toHaveAttribute("aria-pressed", "true");
    expect(await bodyBackground(page), path).toBe(BLACK);
  }

  await toggle(page).click();
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-contrast", "normal");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  expect(await bodyBackground(page)).toBe(CREAM);
});

test("funciona por teclado, informa o estado e o foco fica amarelo no modo", async ({ page }) => {
  await page.goto("/");
  // É o último elemento focável da página: Shift+Tab a partir do início chega nele.
  await page.keyboard.press("Shift+Tab");
  await expect(toggle(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  await expect(toggle(page)).toBeFocused();
  expect(await toggle(page).evaluate((el) => getComputedStyle(el).outlineColor)).toBe(IPE);

  await page.keyboard.press("Space");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await expect(html(page)).toHaveAttribute("data-contrast", "normal");
});

test("sem escolha salva, segue o prefers-contrast do sistema; desligar vence a preferência", async ({ page }) => {
  await page.emulateMedia({ contrast: "more" });
  await page.goto("/");
  await expect(html(page)).not.toHaveAttribute("data-contrast", /.*/);
  expect(await bodyBackground(page)).toBe(BLACK);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  expect(await bodyBackground(page)).toBe(CREAM);
  expect(await contrastCookie(page)).toBe("normal");

  await page.reload();
  expect(await bodyBackground(page)).toBe(CREAM);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
});
