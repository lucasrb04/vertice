import { afterEach, beforeEach, expect, it, vi } from "vitest";

const sendMock = vi.fn();
const closeMock = vi.fn();
const env = { EMAIL_ALERTS_ENABLED: false };
vi.mock("@/lib/alerts/service", () => ({ sendOpportunityAlerts: sendMock }));
vi.mock("@/db", () => ({ closeDb: closeMock }));
vi.mock("@/env", () => ({ getEnv: () => env }));

beforeEach(() => {
  vi.resetModules();
  sendMock.mockReset();
  closeMock.mockReset();
});
afterEach(() => vi.restoreAllMocks());

it("sem EMAIL_ALERTS_ENABLED o script não envia nada e só avisa no log (D65)", async () => {
  env.EMAIL_ALERTS_ENABLED = false;
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await import("@/jobs/send-alerts");
  await vi.waitFor(() => expect(closeMock).toHaveBeenCalled());
  expect(sendMock).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith(expect.stringContaining("[alertas] desligados"));
});

it("com EMAIL_ALERTS_ENABLED=true o script envia e loga as contagens", async () => {
  env.EMAIL_ALERTS_ENABLED = true;
  sendMock.mockResolvedValue({ candidates: 2, emails: 1, opportunities: 1, failed: 0 });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await import("@/jobs/send-alerts");
  await vi.waitFor(() => expect(closeMock).toHaveBeenCalled());
  expect(sendMock).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledWith("[alertas] candidatos=2 emails=1 processos=1 falhas=0");
});
