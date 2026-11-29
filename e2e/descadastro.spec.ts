import { expect, type Page, test } from "@playwright/test";
import {
  closeTestDb,
  emailAlertsEnabled,
  expectNoAxeViolations,
  loginAs,
  setEmailAlerts,
  unsubscribeTokenFor,
} from "./helpers";

test.afterAll(closeTestDb);

let seq = 0;
/** Usuário com alertas ligados e sem sessão no navegador, como quem abre o link do e-mail. */
async function subscriber(page: Page) {
  const email = `descadastro-${Date.now().toString(36)}-${seq++}@unifei.edu.br`;
  await loginAs(page, email, "Aluna Alertas");
  await page.context().clearCookies();
  await setEmailAlerts(email, true);
  return { email, token: await unsubscribeTokenFor(email) };
}

const link = (token: string) => `/descadastro?token=${encodeURIComponent(token)}`;

test("abrir o link não desliga; o botão desliga sem login", async ({ page }) => {
  const { email, token } = await subscriber(page);
  await page.goto(link(token));
  await expect(page.getByRole("heading", { level: 1, name: "Desligar alertas por e-mail" })).toBeVisible();
  expect(await emailAlertsEnabled(email)).toBe(true);
  await expectNoAxeViolations(page);

  await page.getByRole("button", { name: "Desligar alertas" }).click();
  await expect(page.getByRole("status")).toContainText("Pronto: você não vai mais receber alertas de processos novos.");
  await expect(page.getByRole("link", { name: "Meu perfil" })).toBeVisible();
  expect(await emailAlertsEnabled(email)).toBe(false);
  await expectNoAxeViolations(page);
});

test("link adulterado ou sem token mostra o erro e não oferece o botão", async ({ page }) => {
  const { email, token } = await subscriber(page);
  for (const path of [link(`${token.slice(0, -4)}AAAA`), "/descadastro"]) {
    await page.goto(path);
    await expect(page.getByRole("alert")).toHaveText("Este link de descadastro não é válido.");
    await expect(page.getByRole("button", { name: "Desligar alertas" })).toHaveCount(0);
  }
  await expectNoAxeViolations(page);
  expect(await emailAlertsEnabled(email)).toBe(true);
});

test("o endereço do cabeçalho leva à página com o botão", async ({ page }) => {
  const { email, token } = await subscriber(page);
  await page.goto(`/api/descadastro?token=${encodeURIComponent(token)}`);
  await expect(page).toHaveURL(/\/descadastro\?token=/);
  await expect(page.getByRole("button", { name: "Desligar alertas" })).toBeVisible();
  expect(await emailAlertsEnabled(email)).toBe(true);
});

test.describe("zoom de 200%", () => {
  test.use({ viewport: { width: 640, height: 800 } });

  test("a página cabe em 640 px sem rolagem horizontal", async ({ page }) => {
    const { token } = await subscriber(page);
    await page.goto(link(token));
    await expect(page.getByRole("button", { name: "Desligar alertas" })).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});
