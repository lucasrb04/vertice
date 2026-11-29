import { expect, test } from "@playwright/test";
import { closeProcess, closeTestDb, expectNoAxeViolations, insertProcess, loginAs } from "./helpers";

test.afterAll(closeTestDb);

let seq = 0;
async function student(page: import("@playwright/test").Page) {
  const email = `salvar-${Date.now().toString(36)}-${seq++}@unifei.edu.br`;
  await loginAs(page, email, "Aluna Salvos");
}

const saved = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Processos salvos" });

test("salva pela página do processo, vê no painel e remove", async ({ page }) => {
  await student(page);
  const title = `Bolsista salvo ${Date.now().toString(36)}`;
  const { opportunity } = await insertProcess({ title });

  await page.goto(`/processo/${opportunity.slug}`);
  const button = page.getByRole("button", { name: "Salvar processo" });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").filter({ hasText: "Processo salvo." })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto("/painel");
  await expect(saved(page).getByRole("link", { name: title })).toBeVisible();
  await expectNoAxeViolations(page);
  await saved(page)
    .getByRole("button", { name: `Remover ${title} dos salvos` })
    .click();
  await expect(saved(page).getByRole("link", { name: title })).toHaveCount(0);
  await expect(saved(page)).toContainText("Você ainda não salvou nenhum processo.");

  // Voltando à página, o botão já não está marcado.
  await page.goto(`/processo/${opportunity.slug}`);
  await expect(page.getByRole("button", { name: "Salvar processo" })).toHaveAttribute("aria-pressed", "false");
});

test("salva pelo card sem abrir o processo", async ({ page }) => {
  await student(page);
  const title = `Card salvo ${Date.now().toString(36)}`;
  const { project } = await insertProcess({ title });

  await page.goto(`/projeto/${project.slug}`);
  const button = page.getByRole("button", { name: `Salvar ${title}` });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").filter({ hasText: "Processo salvo." })).toBeAttached();
  await expect(page).toHaveURL(new RegExp(`/projeto/${project.slug}$`));
  await page.reload();
  await expect(page.getByRole("button", { name: `Salvar ${title}` })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/painel");
  await expect(saved(page).getByRole("link", { name: title })).toBeVisible();
});

test("processo encerrado depois de salvo: o botão continua na página e remove com aviso", async ({ page }) => {
  await student(page);
  const title = `Encerrado salvo ${Date.now().toString(36)}`;
  const { opportunity } = await insertProcess({ title });
  await page.goto(`/processo/${opportunity.slug}`);
  await page.getByRole("button", { name: "Salvar processo" }).click();
  // O aria-pressed muda na hora; o aviso só vem com a resposta do servidor.
  await expect(page.getByRole("status").filter({ hasText: "Processo salvo." })).toBeVisible();
  await closeProcess(opportunity.id);

  await page.goto(`/processo/${opportunity.slug}`);
  await expect(page.getByText("Processo encerrado")).toBeVisible();
  const button = page.getByRole("button", { name: "Salvar processo" });
  await button.click();
  await expect(page.getByRole("status").filter({ hasText: "Processo removido dos salvos." })).toBeVisible();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(button).toBeFocused();
});

test("no card, a recusa aparece na tela", async ({ page }) => {
  await student(page);
  const title = `Card recusado ${Date.now().toString(36)}`;
  const { project, opportunity } = await insertProcess({ title });
  await page.goto(`/projeto/${project.slug}`);
  // Encerra depois de a página carregar: o servidor recusa e o botão volta ao estado anterior.
  await closeProcess(opportunity.id);
  const button = page.getByRole("button", { name: `Salvar ${title}` });
  await button.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Este processo não está mais aberto para salvar." }),
  ).toBeVisible();
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("visitante: o botão leva ao login e volta para o processo; o card não mostra o botão", async ({ page }) => {
  await page.context().clearCookies();
  const title = `Visitante ${Date.now().toString(36)}`;
  const { opportunity, project } = await insertProcess({ title });

  await page.goto(`/processo/${opportunity.slug}`);
  const link = page.getByRole("link", { name: "Salvar processo" });
  await expect(link).toHaveAttribute("href", `/entrar?next=${encodeURIComponent(`/processo/${opportunity.slug}`)}`);

  await page.goto(`/projeto/${project.slug}`);
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await expect(page.getByRole("button", { name: `Salvar ${title}` })).toHaveCount(0);
});
