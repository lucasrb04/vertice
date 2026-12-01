import { describe, expect, it } from "vitest";
import { contactForViewer } from "@/lib/public/contact";

const email = "d2024000761@unifei.edu.br";

describe("contactForViewer (D69)", () => {
  it("projeto com responsável: contato público, com ou sem sessão", () => {
    expect(contactForViewer({ contactEmail: email, unclaimed: false }, false)).toBe(email);
    expect(contactForViewer({ contactEmail: email, unclaimed: false }, true)).toBe(email);
  });
  it("projeto importado sem e-mail não tem contato a mostrar", () => {
    expect(contactForViewer({ contactEmail: null, unclaimed: true }, true)).toBeNull();
  });
  it("projeto sem responsável: só para quem está logado", () => {
    expect(contactForViewer({ contactEmail: email, unclaimed: true }, false)).toBeNull();
    expect(contactForViewer({ contactEmail: email, unclaimed: true }, true)).toBe(email);
  });
});
