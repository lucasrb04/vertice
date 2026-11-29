"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/guards";
import { saveOpportunity, unsaveOpportunity } from "@/lib/saved/service";
import { type ActionResult, runAction } from "./result";

/** Salva o processo para ver depois no painel (RF14, D66). */
export async function saveOpportunityAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    await saveOpportunity(await requireAuth(), input);
    revalidatePath("/painel");
  });
}

export async function unsaveOpportunityAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    await unsaveOpportunity(await requireAuth(), input);
    revalidatePath("/painel");
  });
}
