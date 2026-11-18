"use server";

import { ValidationError } from "@/lib/domain-errors";
import { INVALID_UNSUBSCRIBE_LINK, verifyUnsubscribeToken } from "@/lib/email/unsubscribe-token";
import { disableEmailAlerts } from "@/lib/profile/service";
import { type ActionResult, runAction } from "./result";

/** Botão da página de descadastro (D64): sem login, o token assinado identifica a pessoa. */
export async function unsubscribeAction(token: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    const userId = verifyUnsubscribeToken(typeof token === "string" ? token : null);
    if (!userId) throw new ValidationError({ token: [INVALID_UNSUBSCRIBE_LINK] });
    await disableEmailAlerts(userId);
    return null;
  });
}
