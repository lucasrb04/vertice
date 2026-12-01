import { describe, expect, it } from "vitest";
import { CONTACT_PLACEHOLDER, stripPersonalContacts } from "@/lib/import/contact-scan";

const P = CONTACT_PLACEHOLDER;

describe("stripPersonalContacts (D69)", () => {
  it("troca e-mail pelo contato do projeto e devolve os e-mails achados", () => {
    expect(stripPersonalContacts("Envie currículo para d2024000761@unifei.edu.br até sexta.")).toEqual({
      text: `Envie currículo para ${P} até sexta.`,
      emails: ["d2024000761@unifei.edu.br"],
      changed: true,
    });
  });
  it("link mailto em Markdown vira o texto do contato, sem link quebrado", () => {
    expect(stripPersonalContacts("Escreva para [a coordenação](mailto:coord@unifei.edu.br).").text).toBe(
      `Escreva para ${P}.`,
    );
  });
  it("troca telefone com ou sem DDD", () => {
    expect(stripPersonalContacts("WhatsApp: (35) 98871-2364.").text).toBe(`WhatsApp: ${P}.`);
    expect(stripPersonalContacts("Ligue 3629-1234 ou 35 988712364").text).toBe(`Ligue ${P} ou ${P}`);
  });
  it("não mexe em datas, horários, valores, editais, links e @ do Instagram", () => {
    const text =
      "Inscrições até 11/03/2027, às 23h59. Bolsa de R$ 700,00. Edital nº 593/2026. Siga https://instagram.com/petunifei e @petunifei. Processo 2026.1, 12 h e 20 vagas.";
    expect(stripPersonalContacts(text)).toEqual({ text, emails: [], changed: false });
  });
});
