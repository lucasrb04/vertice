import { describe, expect, it } from "vitest";
import { onboardingPath, safeNextPath, signInCallbacks, signInErrorPath } from "@/lib/auth/next-path";

describe("safeNextPath", () => {
  it("aceita caminho interno", () => {
    expect(safeNextPath("/processo/x/candidatar")).toBe("/processo/x/candidatar");
    expect(safeNextPath("/processos?q=a&b=1")).toBe("/processos?q=a&b=1");
  });

  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "/a\\b", "/a\nb", "", "x"])(
    "recusa %j",
    (raw) => {
      expect(safeNextPath(raw)).toBe("/painel");
    },
  );

  it("usa o fallback quando ausente ou recusado", () => {
    expect(safeNextPath(undefined)).toBe("/painel");
    expect(safeNextPath(undefined, "/inicio")).toBe("/inicio");
    expect(safeNextPath("//evil.com", "/inicio")).toBe("/inicio");
  });
});

describe("signInErrorPath", () => {
  it("volta a /entrar levando next, que sobrevive ao ida e volta", () => {
    const path = signInErrorPath("/processo/x/candidatar?a=1&b=2");
    expect(path).toBe("/entrar?next=%2Fprocesso%2Fx%2Fcandidatar%3Fa%3D1%26b%3D2");
    expect(new URL(path, "http://x").searchParams.get("next")).toBe("/processo/x/candidatar?a=1&b=2");
  });
});

describe("onboardingPath", () => {
  it("leva ao onboarding sem perder o destino", () => {
    const path = onboardingPath("/processo/x/candidatar");
    expect(path).toBe("/onboarding?next=%2Fprocesso%2Fx%2Fcandidatar");
    expect(new URL(path, "http://x").searchParams.get("next")).toBe("/processo/x/candidatar");
  });

  it("destino que já é o onboarding não é embrulhado de novo", () => {
    expect(onboardingPath("/onboarding")).toBe("/onboarding");
    expect(onboardingPath("/onboarding?next=%2Fpainel")).toBe("/onboarding?next=%2Fpainel");
  });
});

describe("signInCallbacks", () => {
  it("conta nova passa pelo onboarding; as demais vão direto ao destino (D57)", () => {
    expect(signInCallbacks("/processo/x/candidatar")).toEqual({
      callbackURL: "/processo/x/candidatar",
      newUserCallbackURL: "/onboarding?next=%2Fprocesso%2Fx%2Fcandidatar",
      errorCallbackURL: "/entrar?next=%2Fprocesso%2Fx%2Fcandidatar",
    });
  });
});
