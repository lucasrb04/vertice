import { expect, it, vi } from "vitest";

// O script dos alertas roda com tsx na imagem migrate, fora do Next.js (D62): nada na cadeia de imports do
// serviço pode puxar a sessão (next/headers) nem o Better-Auth.
vi.mock("next/headers", () => {
  throw new Error("next/headers na cadeia do script dos alertas");
});
vi.mock("better-auth", () => {
  throw new Error("better-auth na cadeia do script dos alertas");
});

it("o serviço dos alertas não importa a sessão do Next nem o Better-Auth", async () => {
  await expect(import("@/lib/alerts/service")).resolves.toHaveProperty("sendOpportunityAlerts");
});

it("os alertas ficam desligados (D65)", async () => {
  const { ALERTS_ENABLED } = await import("@/lib/alerts/service");
  expect(ALERTS_ENABLED).toBe(false);
});
