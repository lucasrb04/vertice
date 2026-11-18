import { describe, expect, it } from "vitest";
import { createUnsubscribeToken, unsubscribeUrls, verifyUnsubscribeToken } from "@/lib/email/unsubscribe-token";

const SECRET = "s".repeat(32);
const ANA = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BIA = "0a9b8c7d-6e5f-4a3b-9c2d-1e0f9a8b7c6d";

describe("token de descadastro", () => {
  it("o token criado verifica e devolve o mesmo id", () => {
    expect(verifyUnsubscribeToken(createUnsubscribeToken(ANA, SECRET), SECRET)).toBe(ANA);
  });

  it("assinatura adulterada não verifica", () => {
    // O último caractere do base64url tem bits descartados; troca-se um do meio da assinatura.
    const [id, sig] = createUnsubscribeToken(ANA, SECRET).split(".");
    const i = Math.floor(sig.length / 2);
    const tampered = sig.slice(0, i) + (sig[i] === "A" ? "B" : "A") + sig.slice(i + 1);
    expect(verifyUnsubscribeToken(`${id}.${tampered}`, SECRET)).toBeNull();
  });

  it("assinatura de outro usuário não vale para o id de um", () => {
    const [idAna] = createUnsubscribeToken(ANA, SECRET).split(".");
    const [, sigBia] = createUnsubscribeToken(BIA, SECRET).split(".");
    expect(verifyUnsubscribeToken(`${idAna}.${sigBia}`, SECRET)).toBeNull();
  });

  it("outro segredo não verifica", () => {
    expect(verifyUnsubscribeToken(createUnsubscribeToken(ANA, SECRET), "t".repeat(32))).toBeNull();
  });

  it.each([
    "",
    null,
    undefined,
    "abc",
    "a.b.c",
    `${Buffer.from("nao-e-uuid").toString("base64url")}.xyz`,
  ])("entrada malformada %s devolve null", (token) => {
    expect(verifyUnsubscribeToken(token, SECRET)).toBeNull();
  });

  it("não assina id que não é UUID", () => {
    expect(() => createUnsubscribeToken("1", SECRET)).toThrow();
  });

  it("monta os links da página e do one-click", () => {
    const { page, oneClick } = unsubscribeUrls(ANA, "https://verticehub.online", SECRET);
    const token = encodeURIComponent(createUnsubscribeToken(ANA, SECRET));
    expect(page).toBe(`https://verticehub.online/descadastro?token=${token}`);
    expect(oneClick).toBe(`https://verticehub.online/api/descadastro?token=${token}`);
  });
});
