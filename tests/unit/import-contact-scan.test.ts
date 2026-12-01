import { describe, expect, it } from "vitest";
import { hasPersonalContact } from "@/lib/import/contact-scan";

describe("hasPersonalContact (D69)", () => {
  it("acha e-mail no texto", () => {
    expect(hasPersonalContact("Envie currículo para d2024000761@unifei.edu.br até sexta.")).toBe(true);
    expect(hasPersonalContact("Contato: p.x.g12@hotmail.com")).toBe(true);
  });
  it("acha telefone com DDD", () => {
    expect(hasPersonalContact("Chame no WhatsApp (35) 98871-2364.")).toBe(true);
    expect(hasPersonalContact("WhatsApp 35 988712364")).toBe(true);
    expect(hasPersonalContact("Ligue 3629-1234")).toBe(true);
  });
  it("não confunde datas, horários, valores, editais e links", () => {
    expect(
      hasPersonalContact(
        "Inscrições até 11/03/2027, às 23h59. Bolsa de R$ 700,00. Edital nº 593/2026. Siga https://instagram.com/petunifei e @petunifei.",
      ),
    ).toBe(false);
    expect(hasPersonalContact("Processo 2026.1 com 12 h semanais e 20 vagas.")).toBe(false);
  });
});
