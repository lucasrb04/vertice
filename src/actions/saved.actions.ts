"use server";

import { requireAuth } from "@/lib/auth/guards";
import { saveOpportunity, unsaveOpportunity } from "@/lib/saved/service";
import { type ActionResult, runAction } from "./result";

// Sem revalidatePath: no Next 16 ele re-renderiza a página em que a pessoa está, qualquer que seja, e o botão do
// processo encerrado sumiria no clique. O /painel é dinâmico e chega atualizado; a lista dele chama router.refresh().

/** Salva o processo para ver depois no painel (RF14, D66). */
export async function saveOpportunityAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => saveOpportunity(await requireAuth(), input));
}

export async function unsaveOpportunityAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => unsaveOpportunity(await requireAuth(), input));
}
