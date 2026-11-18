import { expect, type Page, test } from "@playwright/test";
import {
  clearOpportunities,
  closeTestDb,
  courseId,
  daysFromNow,
  expectNoAxeViolations,
  insertProcess,
  loginAs,
  setStudentProfile,
  tagProcess,
} from "./helpers";

test.beforeEach(clearOpportunities);
test.afterAll(closeTestDb);

let seq = 0;
async function login(page: Page) {
  const email = `match-${Date.now().toString(36)}-${seq++}@unifei.edu.br`;
  await loginAs(page, email, "Aluna Match");
  return email;
}

const card = (page: Page, title: string) => page.getByRole("article").filter({ hasText: title });

/** "Processo compatível" ensina ROS e é o mais antigo; "Processo qualquer" não tem tags e é o mais recente. */
async function twoProcesses() {
  const { opportunity: match } = await insertProcess({
    title: "Processo compatível",
    createdAt: daysFromNow(-3),
  });
  await tagProcess(match.id, "ROS", "DEVELOPED_SKILL");
  const { opportunity: other } = await insertProcess({ title: "Processo qualquer", createdAt: daysFromNow(-1) });
  return { match, other };
}

test("com perfil, o card mostra o percentual e o motivo, e a ordenação põe o mais compatível antes", async ({
  page,
}) => {
  await twoProcesses();
  const email = await login(page);
  await setStudentProfile(email, { wantToLearn: ["ROS"] });
  await page.goto("/");

  // S_learn = 1 → 0.45 + 0.20 · 0.75 = 60%.
  await expect(card(page, "Processo compatível").getByText("60% compatível")).toBeVisible();
  await expect(card(page, "Processo compatível").getByText("Desenvolve ROS, que você quer aprender.")).toBeVisible();
  await expect(page.getByRole("article").first()).toContainText("Processo qualquer");

  await page.getByLabel("Ordenar por").selectOption({ label: "Maior compatibilidade" });
  await expect(page).toHaveURL(/sort=match/);
  await expect(page.getByRole("article").first()).toContainText("Processo compatível");
  await expect(page.getByText("mais compatíveis primeiro")).toBeVisible();
});

test("curso fora da lista do processo gera o aviso", async ({ page }) => {
  const { opportunity } = await insertProcess({
    title: "Só para Computação",
    targetCourseIds: [await courseId("CCO")],
  });
  await tagProcess(opportunity.id, "ROS", "DEVELOPED_SKILL");
  const email = await login(page);
  await setStudentProfile(email, { courseCode: "FIS", wantToLearn: ["ROS"] });
  await page.goto("/");
  await expect(
    card(page, "Só para Computação").getByText("Voltado a outros cursos; confira no edital se o seu é aceito."),
  ).toBeVisible();
  await expect(card(page, "Só para Computação").getByText("27% compatível")).toBeVisible(); // 0.45 · 60
});

test("sem perfil e visitante: sem selo e sem a ordenação por compatibilidade", async ({ page }) => {
  const { match } = await twoProcesses();
  const sortOptions = page.locator("#ordenacao option");

  await page.goto("/");
  await expect(page.getByText(/% compatível/)).toHaveCount(0);
  await expect(sortOptions.filter({ hasText: "Maior compatibilidade" })).toHaveCount(0);

  await login(page);
  await page.goto("/?sort=match");
  await expect(page.getByText(/% compatível/)).toHaveCount(0);
  await expect(sortOptions.filter({ hasText: "Maior compatibilidade" })).toHaveCount(0);
  // Link compartilhado com sort=match: vale o padrão.
  await expect(page.getByRole("article").first()).toContainText("Processo qualquer");

  await page.goto(`/processo/${match.slug}`);
  await expect(
    page.getByText("Adicione interesses ou habilidades ao seu perfil para ver a compatibilidade."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Montar perfil" }).click();
  await expect(page).toHaveURL(/\/perfil$/);
});

test("a página do processo mostra a compatibilidade com o perfil", async ({ page }) => {
  const { match } = await twoProcesses();
  const email = await login(page);
  await setStudentProfile(email, { wantToLearn: ["ROS"] });
  await page.goto(`/processo/${match.slug}`);
  const box = page.getByRole("region", { name: "Compatibilidade com seu perfil" });
  await expect(box.getByText("60% compatível")).toBeVisible();
  await expect(box.getByText("Desenvolve ROS, que você quer aprender.")).toBeVisible();
});

test("vitrine com selos passa no axe e não rola na horizontal a 640 px", async ({ page }) => {
  await twoProcesses();
  const email = await login(page);
  await setStudentProfile(email, { wantToLearn: ["ROS"] });
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto("/");
  await expect(page.getByText("60% compatível")).toBeVisible();
  await expectNoAxeViolations(page);
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});
