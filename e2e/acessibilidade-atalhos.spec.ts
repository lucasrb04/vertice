import { expect, type Page, test } from "@playwright/test";
import { addProjectMember, clearOpportunities, closeTestDb, insertProcess } from "./helpers";

test.beforeEach(clearOpportunities);
test.afterAll(closeTestDb);

let seq = 0;

async function loginAs(page: Page, email: string, name: string) {
  await page.context().clearCookies();
  const res = await page.request.post("/api/test-auth/login", { data: { email, name } });
  expect(res.status()).toBe(200);
}

const toContent = (page: Page) => page.getByRole("link", { name: "Pular para o conteúdo" });
const toMenu = (page: Page) => page.getByRole("link", { name: "Pular para o menu" });

const focusedId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? "");

/**
 * Alt+dígito como um teclado real gera. `page.keyboard.press("Alt+1")` manda o evento sem o caractere, e o
 * Chromium reconhece a tecla de atalho pelo caractere; por isso o evento vai direto pelo protocolo do Chrome.
 */
async function pressAccessKey(page: Page, digit: "1" | "2") {
  const cdp = await page.context().newCDPSession(page);
  const key = { key: digit, code: `Digit${digit}`, windowsVirtualKeyCode: digit.charCodeAt(0), modifiers: 1 };
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", text: digit, unmodifiedText: digit, ...key });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
  await cdp.detach();
}

/** As quatro páginas do critério (a): vitrine, processo, /publicar e o Kanban (logado como OWNER). */
async function pages(page: Page): Promise<string[]> {
  const id = seq++;
  const { project, opportunity } = await insertProcess({
    title: "Processo dos atalhos",
    internalSelectionEnabled: true,
  });
  const owner = `dona.atalhos.${id}@unifei.edu.br`;
  await loginAs(page, owner, "Dona dos atalhos");
  await addProjectMember(project.id, owner, "OWNER");
  return [
    "/",
    `/processo/${opportunity.slug}`,
    "/publicar",
    `/projetos/${project.id}/processos/${opportunity.id}/candidatos`,
  ];
}

test("o primeiro Tab mostra Pular para o conteúdo e Enter leva o foco ao conteúdo principal", async ({ page }) => {
  for (const path of await pages(page)) {
    await page.goto(path);
    await page.keyboard.press("Tab");
    await expect(toContent(page), path).toBeFocused();
    await expect(toContent(page), path).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect.poll(() => focusedId(page), path).toBe("conteudo");
  }
});

test("o segundo Tab mostra Pular para o menu e Enter leva o foco ao menu", async ({ page }) => {
  for (const path of await pages(page)) {
    await page.goto(path);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(toMenu(page), path).toBeFocused();
    await expect(toMenu(page), path).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect.poll(() => focusedId(page), path).toBe("menu");
  }
});

test("sem foco de teclado os links não aparecem", async ({ page }) => {
  await page.goto("/");
  for (const link of [toContent(page), toMenu(page)]) {
    const box = await link.boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(1);
    expect(box?.height ?? 0).toBeLessThanOrEqual(1);
  }
});

test("teclas de atalho 1 e 2 levam ao conteúdo e ao menu", async ({ page }) => {
  for (const path of await pages(page)) {
    await page.goto(path);
    await expect(toContent(page), path).toHaveAttribute("accesskey", "1");
    await expect(toMenu(page), path).toHaveAttribute("accesskey", "2");
    await pressAccessKey(page, "1");
    await expect.poll(() => focusedId(page), path).toBe("conteudo");
    await pressAccessKey(page, "2");
    await expect.poll(() => focusedId(page), path).toBe("menu");
  }
});

// Um salto por fragmento cria entrada de histórico sem estado, que o roteador do App Router ignora no Voltar.
test("o salto não muda a URL nem o histórico, e o Voltar segue funcionando", async ({ page }) => {
  const [, processPath] = await pages(page);
  await page.goto("/");
  const historyLength = await page.evaluate(() => history.length);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect.poll(() => focusedId(page)).toBe("conteudo");
  await pressAccessKey(page, "2");
  await expect.poll(() => focusedId(page)).toBe("menu");
  expect(new URL(page.url()).hash).toBe("");
  expect(await page.evaluate(() => history.length)).toBe(historyLength);

  await page.getByRole("link", { name: "Processo dos atalhos" }).first().click();
  await expect(page).toHaveURL(processPath!);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Processo dos atalhos" }).first()).toBeVisible();
});

// Com tabindex fixo, o clique numa área sem controle focaria o contêiner e o Tab seguinte voltaria ao topo.
test("clicar no texto do conteúdo não foca o contêiner, antes nem depois de um salto", async ({ page }) => {
  await page.goto("/privacidade");
  for (const jumped of [false, true]) {
    if (jumped) {
      await pressAccessKey(page, "1");
      await expect.poll(() => focusedId(page)).toBe("conteudo");
    }
    await page.getByRole("main").getByRole("heading", { level: 1 }).click();
    expect(await focusedId(page), `depois do salto: ${jumped}`).not.toBe("conteudo");
    await expect(page.locator("#conteudo")).not.toHaveAttribute("tabindex");
    await expect(page.locator("#menu")).not.toHaveAttribute("tabindex");
  }
});

test.describe("celular de 360 px", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test("Pular para o menu leva a um menu visível, com e sem sessão", async ({ page }) => {
    for (const logged of [false, true]) {
      if (logged) await loginAs(page, `aluna.atalhos.${seq++}@unifei.edu.br`, "Aluna dos atalhos");
      await page.goto("/");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(toMenu(page)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect.poll(() => focusedId(page)).toBe("menu");
      await expect(page.locator("#menu")).toBeVisible();
    }
  });
});
