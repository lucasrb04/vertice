import { describe, expect, it } from "vitest";
import { CONTRAST_COOKIE, parseContrast } from "@/lib/contrast";

describe("parseContrast", () => {
  it("aceita as duas escolhas gravadas pelo botão", () => {
    expect(parseContrast("high")).toBe("high");
    expect(parseContrast("normal")).toBe("normal");
  });

  it("sem escolha válida devolve null, para valer prefers-contrast", () => {
    expect(parseContrast(undefined)).toBeNull();
    expect(parseContrast("")).toBeNull();
    expect(parseContrast("HIGH")).toBeNull();
    expect(parseContrast('high" onload="x')).toBeNull();
  });

  it("o cookie tem o nome do projeto", () => {
    expect(CONTRAST_COOKIE).toBe("vertice-contrast");
  });
});
