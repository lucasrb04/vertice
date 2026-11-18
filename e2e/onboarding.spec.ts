import { expect, type Page, test } from "@playwright/test";
import { closeTestDb, expectNoAxeViolations, insertProcess, loginAs } from "./helpers";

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

test("sem sessão, /onboarding leva ao login", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fonboarding$/);
});

test("faz o onboarding nos 3 passos e vê os dados em /perfil", async ({ page }) => {
  await newStudent(page);
  await page.goto("/painel");
  await page.getByRole("link", { name: "Montar perfil" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  // Ao abrir, o foco segue o padrão da página (link de salto no primeiro Tab); só a troca de passo move o foco.
  await expect(page.getByRole("heading", { level: 2, name: "Seus estudos" })).toBeVisible();
  await page.getByRole("combobox", { name: "Curso" }).click();
  await page.getByRole("option", { name: "Física" }).click();
  await page.getByLabel("Período").fill("2");
  await page.getByRole("checkbox", { name: "Iniciação científica" }).check();
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Interesses e bolsa" })).toBeFocused();
  await page.getByRole("button", { name: "Adicionar Robótica" }).click();
  await expect(page.getByRole("list", { name: "Tags escolhidas: Interesses" }).getByText("Robótica")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Já sei e quero aprender" })).toBeFocused();
  await pickTag(page, "Já sei", "Python");
  await pickTag(page, "Quero aprender", "ROS");
  // Voltar não perde o que foi escolhido.
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect(page.getByRole("list", { name: "Tags escolhidas: Interesses" }).getByText("Robótica")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("checkbox", { name: /Quero receber por e-mail/ })).not.toBeChecked();
  await page.getByRole("button", { name: "Concluir" }).click();

  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByRole("link", { name: "Montar perfil" })).toHaveCount(0);
  await page.goto("/perfil");
  await expect(page.getByRole("combobox", { name: "Curso" })).toHaveText("Física");
  await expect(page.getByLabel("Período")).toHaveValue("2");
  await expect(page.getByRole("checkbox", { name: "Iniciação científica" })).toBeChecked();
  await expect(page.getByRole("list", { name: "Tags escolhidas: Já sei" }).getByText("Python")).toBeVisible();
  await expect(page.getByRole("list", { name: "Tags escolhidas: Quero aprender" }).getByText("ROS")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Quero receber por e-mail/ })).not.toBeChecked();
});

test("pular leva ao next e tira o convite do painel", async ({ page }) => {
  await newStudent(page);
  await page.goto("/onboarding?next=/minhas-candidaturas");
  await page.getByRole("button", { name: "Pular por enquanto" }).click();
  await expect(page).toHaveURL(/\/minhas-candidaturas$/);
  await page.goto("/painel");
  await expect(page.getByRole("heading", { name: "Monte seu perfil" })).toHaveCount(0);
});

test("next externo no onboarding cai no painel", async ({ page }) => {
  await newStudent(page);
  await page.goto("/onboarding?next=//evil.com");
  await page.getByRole("button", { name: "Pular por enquanto" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/painel$/);
});

test("concluir o onboarding mantém os links já gravados", async ({ page }) => {
  await newStudent(page);
  await page.goto("/perfil");
  await page.getByLabel("GitHub").fill("https://github.com/aluna");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("status").getByText("Perfil salvo.")).toBeVisible();

  await page.goto("/onboarding");
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Concluir" }).click();
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/perfil");
  await expect(page.getByLabel("GitHub")).toHaveValue("https://github.com/aluna");
});

test("a candidatura vem com curso e período do perfil", async ({ page }) => {
  const { opportunity } = await insertProcess({ title: "Processo do perfil", internalSelectionEnabled: true });
  await newStudent(page);
  await page.goto("/perfil");
  await page.getByRole("combobox", { name: "Curso" }).click();
  await page.getByRole("option", { name: "Física" }).click();
  await page.getByLabel("Período").fill("5");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("status").getByText("Perfil salvo.")).toBeVisible();

  await page.goto(`/processo/${opportunity.slug}/candidatar`);
  await expect(page.getByRole("combobox", { name: "Curso" })).toHaveText("Física");
  await expect(page.getByLabel("Período")).toHaveValue("5");
});

test("/onboarding passa no axe e não rola na horizontal a 640 px, nos 3 passos", async ({ page }) => {
  await newStudent(page);
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto("/onboarding");
  for (const step of ["Seus estudos", "Interesses e bolsa", "Já sei e quero aprender"]) {
    await expect(page.getByRole("heading", { level: 2, name: step })).toBeVisible();
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
    if (step !== "Já sei e quero aprender") await page.getByRole("button", { name: "Continuar" }).click();
  }
});

test("erro ao continuar é anunciado e mantém o passo", async ({ page }) => {
  await newStudent(page);
  await page.goto("/onboarding");
  await page.getByLabel("Período").fill("13");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("alert").getByText("Revise os campos destacados.")).toBeVisible();
  await expect(page.getByText("Informe um período de 1 a 12.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Seus estudos" })).toBeVisible();
});

test("onboarding aberto antes não apaga o link gravado em outra aba", async ({ page, context }) => {
  await newStudent(page);
  await page.goto("/onboarding");

  const other = await context.newPage();
  await other.goto("/perfil");
  await other.getByLabel("GitHub").fill("https://github.com/aluna");
  await other.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(other.getByRole("status").getByText("Perfil salvo.")).toBeVisible();
  await other.close();

  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Concluir" }).click();
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/perfil");
  await expect(page.getByLabel("GitHub")).toHaveValue("https://github.com/aluna");
});
