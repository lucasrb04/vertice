import { afterEach, expect, it, vi } from "vitest";

const sendMock = vi.fn();
const closeMock = vi.fn();
vi.mock("@/lib/alerts/service", () => ({ ALERTS_ENABLED: false, sendOpportunityAlerts: sendMock }));
vi.mock("@/db", () => ({ closeDb: closeMock }));

afterEach(() => vi.restoreAllMocks());

it("com os alertas desligados o script não envia nada e só avisa no log (D65)", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await import("@/jobs/send-alerts");
  await vi.waitFor(() => expect(closeMock).toHaveBeenCalled());
  expect(sendMock).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith(expect.stringContaining("[alertas] desligados"));
});
