"use server";

import { z } from "zod";
import { ValidationError } from "@/lib/domain-errors";
import { INVALID_UNSUBSCRIBE_LINK, verifyUnsubscribeToken } from "@/lib/email/unsubscribe-token";
import { disableEmailAlerts } from "@/lib/profile/service";
import { type ActionResult, runAction } from "./result";

/** Botão da página de descadastro (D64): sem login, o token assinado identifica a pessoa. */
// O token tem ~92 caracteres; o teto só barra lixo antes do HMAC.
const tokenSchema = z.string().max(256);

export async function unsubscribeAction(token: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    const parsed = tokenSchema.safeParse(token);
    const userId = parsed.success ? verifyUnsubscribeToken(parsed.data) : null;
    if (!userId) throw new ValidationError({ token: [INVALID_UNSUBSCRIBE_LINK] });
    await disableEmailAlerts(userId);
    return null;
  });
}
