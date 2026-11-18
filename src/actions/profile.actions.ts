"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/guards";
import { saveProfile, skipOnboarding } from "@/lib/profile/service";
import type { ProfileInput } from "@/lib/validation/profile";
import { type ActionResult, runAction } from "./result";

/** Grava o perfil do usuário da sessão; o serviço valida a entrada com o schema Zod. */
export async function saveProfileAction(input: unknown): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireAuth();
    await saveProfile(user, input as ProfileInput);
    revalidatePath("/perfil");
    revalidatePath("/painel");
    return null;
  });
}

export async function skipOnboardingAction(): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireAuth();
    await skipOnboarding(user);
    revalidatePath("/painel");
    return null;
  });
}
