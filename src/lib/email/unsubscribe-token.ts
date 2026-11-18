import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getEnv } from "@/env";

/**
 * Token de descadastro sem estado (D20, D64): `base64url(userId).base64url(HMAC)`. A chave sai do
 * BETTER_AUTH_SECRET por HKDF com rótulo próprio, para não reusar a chave da sessão. Não expira: o token só
 * desliga os alertas, e o link de um e-mail antigo deve continuar funcionando.
 */

export const INVALID_UNSUBSCRIBE_LINK = "Este link de descadastro não é válido.";

const uuid = z.uuid();

function key(secret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "", "vertice-unsubscribe-v1", 32));
}

function sign(userId: string, secret: string): Buffer {
  return createHmac("sha256", key(secret)).update(`unsubscribe:v1:${userId}`).digest();
}

export function createUnsubscribeToken(userId: string, secret: string = getEnv().BETTER_AUTH_SECRET): string {
  const id = uuid.parse(userId);
  return `${Buffer.from(id).toString("base64url")}.${sign(id, secret).toString("base64url")}`;
}

/** O id do usuário, ou `null` para token ausente, malformado ou com assinatura que não confere. */
export function verifyUnsubscribeToken(
  token: string | null | undefined,
  secret: string = getEnv().BETTER_AUTH_SECRET,
): string | null {
  const parts = token?.split(".") ?? [];
  if (parts.length !== 2) return null;
  const id = uuid.safeParse(Buffer.from(parts[0], "base64url").toString("utf8"));
  if (!id.success) return null;
  const given = Buffer.from(parts[1], "base64url");
  const expected = sign(id.data, secret);
  return given.length === expected.length && timingSafeEqual(given, expected) ? id.data : null;
}

/** Página com o botão (link no corpo do e-mail) e rota do one-click do RFC 8058 (cabeçalho). */
export function unsubscribeUrls(
  userId: string,
  appUrl: string = getEnv().NEXT_PUBLIC_APP_URL,
  secret?: string,
): { page: string; oneClick: string } {
  const query = `?token=${encodeURIComponent(createUnsubscribeToken(userId, secret))}`;
  return {
    page: new URL(`/descadastro${query}`, appUrl).toString(),
    oneClick: new URL(`/api/descadastro${query}`, appUrl).toString(),
  };
}
