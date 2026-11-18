import { expect, type Page, test } from "@playwright/test";
import { closeTestDb, expectNoAxeViolations, loginAs } from "./helpers";

test.afterAll(closeTestDb);

let seq = 0;
/** Usuário novo a cada teste: o perfil começa vazio. */
async function newStudent(page: Page) {
  const email = `perfil-${Date.now().toString(36)}-${seq++}@unifei.edu.br`;
  await loginAs(page, email, "Aluna Perfil");
  return email;
}

/** Escolhe uma tag existente pela busca do combobox `name`. */
async function pickTag(page: Page, name: string, tag: string) {
  const input = page.getByRole("combobox", { name });
  await input.fill(tag.slice(0, 4));
  await page.getByRole("option", { name: tag, exact: true }).click();
  await expect(page.getByRole("list", { name: `Tags escolhidas: ${name}` }).getByText(tag)).toBeVisible();
}

async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test("sem sessão, /perfil leva ao login", async ({ page }) => {
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fperfil$/);
});

test("o menu da conta leva a Meu perfil", async ({ page }) => {
  await newStudent(page);
  await page.goto("/painel");
  await page.getByRole("button", { name: /Menu da conta/ }).click();
  await page.getByRole("menuitem", { name: "Meu perfil" }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  await expect(page.getByRole("heading", { level: 1, name: "Meu perfil" })).toBeVisible();
});

test("edita o perfil e os dados voltam ao recarregar", async ({ page }) => {
  await newStudent(page);
  await page.goto("/perfil");

  await page.getByRole("combobox", { name: "Curso" }).click();
  await page.getByRole("option", { name: "Física" }).click();
  await page.getByLabel("Período").fill("4");
  await page.getByRole("checkbox", { name: "Extensão" }).check();
  await page.getByRole("radio", { name: "Priorizo bolsa remunerada" }).check();
  await pickTag(page, "Interesses", "Robótica");
  await pickTag(page, "Já sei", "Python");
  await page.getByRole("combobox", { name: "Nível em Python" }).selectOption({ label: "Avançado" });
  await pickTag(page, "Quero aprender", "SolidWorks");
  await page.getByRole("checkbox", { name: /Quero receber por e-mail/ }).check();
  await page.getByLabel("GitHub").fill("https://github.com/aluna");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("status").getByText("Perfil salvo.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Curso" })).toHaveText("Física");
  await expect(page.getByLabel("Período")).toHaveValue("4");
  await expect(page.getByRole("checkbox", { name: "Extensão" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Priorizo bolsa remunerada" })).toBeChecked();
  await expect(page.getByRole("list", { name: "Tags escolhidas: Interesses" }).getByText("Robótica")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Nível em Python" })).toHaveValue("3");
  await expect(
    page.getByRole("list", { name: "Tags escolhidas: Quero aprender" }).getByText("SolidWorks"),
  ).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Quero receber por e-mail/ })).toBeChecked();
  await expect(page.getByLabel("GitHub")).toHaveValue("https://github.com/aluna");
});

test("link http mostra o erro no campo e não salva", async ({ page }) => {
  await newStudent(page);
  await page.goto("/perfil");
  await page.getByLabel("GitHub").fill("http://github.com/aluna");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByText("Use um link começando com https://")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("GitHub")).toHaveValue("");
});

test("/perfil passa no axe e não rola na horizontal a 640 px", async ({ page }) => {
  await newStudent(page);
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto("/perfil");
  await pickTag(page, "Já sei", "Python");
  await expectNoAxeViolations(page);
  await expectNoHorizontalScroll(page);
});
