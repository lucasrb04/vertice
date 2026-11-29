import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { DEMO_OWNER_EMAIL, DEMO_STUDENT_EMAIL } from "../src/db/demo-accounts";
import { PUBLISH_TIP_COOKIE } from "../src/lib/public/publish-tip";
import { closeTestDb, idsBySlug, loginAs } from "./helpers";

// Capturas da 4.6 (D67), com os dados do seed de demonstração. `pnpm capturas`; destino em CAPTURAS_DIR.
const DIR = resolve(process.env.CAPTURAS_DIR ?? "capturas");
const DESKTOP = { width: 1280, height: 860 };
const MOBILE = { width: 390, height: 844 };

test.beforeAll(() => mkdirSync(DIR, { recursive: true }));
const NAMES = [
  "cenario1-lista",
  "cenario1-processo",
  "cenario2-lista",
  "cenario2-candidatura",
  "cenario3-publicar",
  "cenario3-candidatos",
];
// A data só vai para capturas.txt se as seis foram gravadas nesta execução (início marcado em capturas-setup.ts):
// com uma falha, ela ficaria ao lado de imagens antigas. Uma flag em memória se perderia, porque o Playwright troca
// de worker depois de uma falha.
const fresh = (name: string) => {
  try {
    return statSync(resolve(DIR, `${name}.png`)).mtimeMs >= Number(process.env.CAPTURAS_START);
  } catch {
    return false;
  }
};
test.afterAll(async () => {
  await closeTestDb();
  if (!NAMES.every(fresh)) return;
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "long" }).format(
    new Date(),
  );
  writeFileSync(
    resolve(DIR, "capturas.txt"),
    `Capturas do Vértice geradas em ${date} pelo pnpm capturas (seed de demonstração).\n`,
  );
});

async function shot(page: Page, name: string) {
  // Sem o indicador do servidor de desenvolvimento, o cursor piscando ou animações de entrada no meio da imagem.
  await page.addStyleTag({
    content:
      "nextjs-portal{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}",
  });
  await page.screenshot({ path: resolve(DIR, `${name}.png`) });
}

/** Visitante (ou a conta dada) com a dica "Lidera uma equipe…" já fechada: ela tomaria a primeira dobra. */
async function as(page: Page, account?: { email: string; name: string }) {
  if (account) await loginAs(page, account.email, account.name);
  else await page.context().clearCookies();
  await page.context().addCookies([{ name: PUBLISH_TIP_COOKIE, value: "0", domain: "localhost", path: "/" }]);
}
const student = (page: Page) => as(page, { email: DEMO_STUDENT_EMAIL, name: "Demo Estudante" });
const owner = (page: Page) => as(page, { email: DEMO_OWNER_EMAIL, name: "Demo Vértice" });

test("cenário 1: lista com Física e Extensão, na largura de celular", async ({ page }) => {
  await as(page);
  await page.setViewportSize(MOBILE);
  await page.goto("/?course=FIS&category=EXTENSION");
  await expect(page.getByRole("link", { name: "Demo Monitor de experimentos de Física" })).toBeVisible();
  await shot(page, "cenario1-lista");
});

test("cenário 1: página do processo de extensão", async ({ page }) => {
  await as(page);
  await page.setViewportSize(DESKTOP);
  await page.goto("/processo/demo-monitor-experimentos-fisica");
  await expect(page.getByRole("heading", { level: 1, name: "Demo Monitor de experimentos de Física" })).toBeVisible();
  await shot(page, "cenario1-processo");
});

test("cenário 2: lista com compatibilidade e motivos", async ({ page }) => {
  await student(page);
  // Mais alta: o card inteiro, com o selo e os motivos, cabe abaixo dos filtros.
  await page.setViewportSize({ width: DESKTOP.width, height: 1040 });
  await page.goto("/?sort=match");
  const card = page.getByRole("article").filter({ hasText: "Demo Iniciação científica em física de materiais" });
  await expect(card.getByText(/% compatível/)).toBeVisible();
  await shot(page, "cenario2-lista");
});

test("cenário 2: minhas candidaturas", async ({ page }) => {
  await student(page);
  await page.setViewportSize(DESKTOP);
  await page.goto("/minhas-candidaturas");
  await expect(page.getByRole("link", { name: "Demo Monitor de divulgação científica" })).toBeVisible();
  await shot(page, "cenario2-candidatura");
});

test("cenário 3: publicar processo com o prazo vazio", async ({ page }) => {
  await owner(page);
  await page.setViewportSize(DESKTOP);
  const { projectId } = await idsBySlug("demo-monitor-experimentos-fisica");
  await page.goto(`/projetos/${projectId}/processos/novo`);
  await page.getByLabel("Título do processo").fill("Monitor de oficinas de astronomia");
  await page
    .getByLabel("Descrição das atividades")
    .fill("Preparar e acompanhar as oficinas de astronomia nas escolas.");
  await page.getByLabel("Link do edital ou formulário").fill("https://example.org/edital-astronomia.pdf");
  await page.getByRole("button", { name: "Publicar" }).click();
  const deadline = page.getByLabel("Prazo final de inscrição");
  await expect(deadline).toHaveAttribute("aria-invalid", "true");
  await deadline.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, "cenario3-publicar");
});

test("cenário 3: candidatos com o diálogo Mover para", async ({ page }) => {
  await owner(page);
  await page.setViewportSize(DESKTOP);
  const { projectId, opportunityId } = await idsBySlug("demo-monitor-divulgacao-cientifica");
  await page.goto(`/projetos/${projectId}/processos/${opportunityId}/candidatos`);
  await page.getByRole("button", { name: "Mover para (Demo Ana Lima)" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("combobox", { name: "Etapa de destino" }).click();
  await page.getByRole("option", { name: "Entrevista" }).click();
  await expect(dialog.getByRole("combobox", { name: "Etapa de destino" })).toContainText("Entrevista");
  await shot(page, "cenario3-candidatos");
});
