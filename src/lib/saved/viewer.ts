import { getSessionUser } from "@/lib/auth/session";
import { savedIdsAmong } from "./service";

/**
 * Salvos de quem vê, entre os processos da página; `null` sem sessão. Isolado da página pública: um erro aqui só
 * tira os botões de salvar.
 */
export async function viewerSavedIds(opportunityIds: string[]): Promise<Set<string> | null> {
  try {
    const sessionUser = await getSessionUser();
    return sessionUser ? await savedIdsAmong(sessionUser.id, opportunityIds) : null;
  } catch {
    // Sem o objeto do erro: o do Drizzle traz a consulta e os parâmetros.
    console.error("[salvos] falha ao consultar os processos salvos");
    return null;
  }
}
