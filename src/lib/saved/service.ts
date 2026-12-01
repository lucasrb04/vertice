import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import type { ProjectCategory } from "@/db/schema";
import { opportunities, projects, savedOpportunities } from "@/db/schema";
import { NotFoundError } from "@/lib/auth/errors";
import type { AuthUser } from "@/lib/auth/guards";
import { DomainError, fromZodError } from "@/lib/domain-errors";
import { closedOnDate, openOpportunitySql } from "@/lib/opportunities/status";
import { publicOpportunitySql } from "@/lib/public/queries";
import { savedOpportunitySchema } from "@/lib/validation/saved";

/** Teto por pessoa (D66): a lista do painel não cresce sem fim e não precisa de rate limit. */
export const SAVED_LIMIT = 50;
export const SAVED_LIMIT_REACHED = `Você já tem ${SAVED_LIMIT} processos salvos. Remova algum para salvar outro.`;

export type SavedItem = {
  id: string;
  slug: string;
  title: string;
  projectName: string;
  projectAcronym: string | null;
  category: ProjectCategory;
  /** Nulo = inscrições contínuas (D69). */
  deadlineAt: Date | null;
  isOpen: boolean;
  closedOn: Date | null;
};

function parse(input: unknown): string {
  const parsed = savedOpportunitySchema.safeParse(input);
  if (!parsed.success) throw fromZodError(parsed.error);
  return parsed.data.opportunityId;
}

/** Salva processo aberto e público da instituição do usuário; outro caso é "não encontrado". Idempotente. */
export async function saveOpportunity(user: AuthUser, input: unknown, now: Date = new Date()): Promise<void> {
  const opportunityId = parse(input);
  const [target] = await db
    .select({ id: opportunities.id })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(
      and(
        eq(opportunities.id, opportunityId),
        eq(opportunities.institutionId, user.institutionId),
        openOpportunitySql(now),
        publicOpportunitySql(),
      ),
    );
  if (!target) throw new NotFoundError();

  const [{ total }] = await db
    .select({ total: count() })
    .from(savedOpportunities)
    .where(eq(savedOpportunities.userId, user.id));
  if (total >= SAVED_LIMIT) {
    const [already] = await db
      .select({ id: savedOpportunities.id })
      .from(savedOpportunities)
      .where(and(eq(savedOpportunities.userId, user.id), eq(savedOpportunities.opportunityId, opportunityId)));
    if (already) return;
    throw new DomainError("SAVED_LIMIT", SAVED_LIMIT_REACHED);
  }
  await db.insert(savedOpportunities).values({ userId: user.id, opportunityId }).onConflictDoNothing();
}

/** Remove dos salvos do próprio usuário; remover o que não está salvo não é erro. */
export async function unsaveOpportunity(user: AuthUser, input: unknown): Promise<void> {
  const opportunityId = parse(input);
  await db
    .delete(savedOpportunities)
    .where(and(eq(savedOpportunities.userId, user.id), eq(savedOpportunities.opportunityId, opportunityId)));
}

/** Quais dos processos pedidos o usuário salvou, para marcar os botões dos cards. */
export async function savedIdsAmong(userId: string, opportunityIds: string[]): Promise<Set<string>> {
  if (opportunityIds.length === 0) return new Set();
  const rows = await db
    .select({ id: savedOpportunities.opportunityId })
    .from(savedOpportunities)
    .where(and(eq(savedOpportunities.userId, userId), inArray(savedOpportunities.opportunityId, opportunityIds)));
  return new Set(rows.map((r) => r.id));
}

/**
 * Salvos que continuam visíveis ao público: abertos do prazo mais próximo ao mais distante, depois encerrados do
 * mais recente ao mais antigo. O oculto pela moderação some, mas a linha fica e volta com ele.
 */
export async function listSavedOpportunities(user: AuthUser, now: Date = new Date()): Promise<SavedItem[]> {
  const isOpen = sql<boolean>`(${openOpportunitySql(now)})`;
  // Projeto arquivado encerra o processo com o prazo ainda adiante: limita ao agora para não passar à frente.
  const closedOrder = sql`least(coalesce(${opportunities.closedAt}, ${opportunities.deadlineAt}), ${now.toISOString()}::timestamptz)`;
  const rows = await db
    .select({
      id: opportunities.id,
      slug: opportunities.slug,
      title: opportunities.title,
      projectName: projects.name,
      projectAcronym: projects.acronym,
      category: projects.category,
      deadlineAt: opportunities.deadlineAt,
      closedAt: opportunities.closedAt,
      status: opportunities.status,
      isOpen,
    })
    .from(savedOpportunities)
    .innerJoin(opportunities, eq(opportunities.id, savedOpportunities.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(
      and(
        eq(savedOpportunities.userId, user.id),
        eq(opportunities.institutionId, user.institutionId),
        publicOpportunitySql(),
      ),
    )
    .orderBy(
      desc(isOpen),
      sql`case when ${isOpen} then ${opportunities.deadlineAt} end asc nulls last`,
      desc(closedOrder),
      asc(opportunities.id),
    );
  // Projeto arquivado encerra o processo sem data própria: aí `closedOn` fica nulo.
  return rows.map(({ closedAt, status, ...row }) => ({
    ...row,
    closedOn: row.isOpen ? null : closedOnDate({ status, deadlineAt: row.deadlineAt, closedAt }, now),
  }));
}
