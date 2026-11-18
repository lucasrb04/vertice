import { UnauthorizedError } from "@/lib/auth/errors";
import { resolveActiveUser } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { logError } from "@/lib/log";
import { calculateOpportunityMatch, type MatchResult, type MatchStudent } from "./engine";
import { loadMatchOpportunities, loadMatchStudent } from "./inputs";

export { loadMatchOpportunities, loadMatchStudent };

/** Aluno da sessão; sem sessão, banido ou sessão inválida, `null` (a página segue como visitante, D40). */
export async function loadViewerMatchStudent(sessionUser: { id: string } | null): Promise<MatchStudent | null> {
  try {
    const user = await resolveActiveUser(sessionUser);
    return await loadMatchStudent(user.id);
  } catch (err) {
    if (err instanceof UnauthorizedError) return null;
    throw err;
  }
}

export async function getViewerMatchStudent(): Promise<MatchStudent | null> {
  return loadViewerMatchStudent(await getSessionUser());
}

/**
 * Compatibilidade do visitante com um processo, para a página do processo (D60). Isolada do resto da página:
 * qualquer erro aqui só tira o selo e o convite, sem apagar a candidatura nem a denúncia do visitante.
 */
export async function findViewerMatch(
  sessionUser: { id: string } | null,
  opportunityId: string,
  isOpen: boolean,
): Promise<{ match: MatchResult | null; showInvite: boolean }> {
  try {
    const student = await loadViewerMatchStudent(sessionUser);
    if (!isOpen) return { match: null, showInvite: false };
    if (!student) return { match: null, showInvite: sessionUser !== null };
    const input = (await loadMatchOpportunities([opportunityId])).get(opportunityId);
    return { match: input ? calculateOpportunityMatch(student, input) : null, showInvite: false };
  } catch (error) {
    logError("[compatibilidade] falha ao calcular na página do processo", error);
    return { match: null, showInvite: false };
  }
}
