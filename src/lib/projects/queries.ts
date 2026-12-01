import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import type { ProjectCategory, ProjectRole, ProjectStatus } from "@/db/schema";
import { applications, courses, opportunities, projectMembers, projects, users } from "@/db/schema";
import { IN_PROGRESS_STATUSES } from "@/lib/applications/labels";
import type { AuthUser, ProjectAccess } from "@/lib/auth/guards";
import { getHiddenReasons } from "@/lib/moderation/queries";
import { isHidden } from "@/lib/moderation/service";
import { closedOnDate, isOpportunityOpen, openOpportunitySql } from "@/lib/opportunities/status";
import type { ProjectStats } from "@/lib/projects/stats";

/** Projetos de que o usuário é membro, com os números do `/painel`, somados sobre todos os processos de cada um. */
export async function listMyProjects(
  user: AuthUser,
  now: Date = new Date(),
): Promise<
  Array<{
    id: string;
    name: string;
    acronym: string | null;
    category: ProjectCategory;
    status: ProjectStatus;
    role: ProjectRole;
    stats: ProjectStats;
  }>
> {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      acronym: projects.acronym,
      category: projects.category,
      status: projects.status,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(and(eq(projectMembers.userId, user.id), eq(projects.institutionId, user.institutionId)))
    .orderBy(asc(projects.name));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [opportunityTotals, applicationTotals] = await Promise.all([
    db
      .select({
        projectId: opportunities.projectId,
        open: sql<number>`count(*) filter (where ${openOpportunitySql(now)})`.mapWith(Number),
        views: sql<number>`coalesce(sum(${opportunities.viewsCount}), 0)`.mapWith(Number),
        externalClicks: sql<number>`coalesce(sum(${opportunities.externalClicksCount}), 0)`.mapWith(Number),
      })
      .from(opportunities)
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .where(inArray(opportunities.projectId, ids))
      .groupBy(opportunities.projectId),
    db
      .select({ projectId: opportunities.projectId, inProgress: count() })
      .from(applications)
      .innerJoin(opportunities, eq(opportunities.id, applications.opportunityId))
      .where(and(inArray(opportunities.projectId, ids), inArray(applications.status, [...IN_PROGRESS_STATUSES])))
      .groupBy(opportunities.projectId),
  ]);
  const byOpportunities = new Map(opportunityTotals.map((t) => [t.projectId, t]));
  const byApplications = new Map(applicationTotals.map((t) => [t.projectId, t.inProgress]));

  return rows.map((r) => {
    const o = byOpportunities.get(r.id);
    return {
      ...r,
      stats: {
        openOpportunities: o?.open ?? 0,
        inProgressApplications: byApplications.get(r.id) ?? 0,
        views: o?.views ?? 0,
        externalClicks: o?.externalClicks ?? 0,
      },
    };
  });
}

export async function listProjectsUserCanPublishIn(user: AuthUser): Promise<Array<{ id: string; name: string }>> {
  return db
    .select({ id: projects.id, name: projects.name })
    .from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .where(
      and(
        eq(projectMembers.userId, user.id),
        inArray(projectMembers.role, ["OWNER", "ADMIN"]),
        eq(projects.status, "ACTIVE"),
        eq(projects.institutionId, user.institutionId),
      ),
    )
    .orderBy(asc(projects.name));
}

export type PanelOpportunity = {
  id: string;
  /** Para o link público (`/processo/[slug]`) que o organizador divulga. */
  slug: string;
  title: string;
  /** Nulo = inscrições contínuas (D69). */
  deadlineAt: Date | null;
  closedOn: Date | null;
  vacanciesCount: number;
  hasExternalUrl: boolean;
  internalSelectionEnabled: boolean;
  /** Zero para quem não tem membership real: a contagem é dado da equipe. */
  applicationsCount: number;
  /** Acumulados desde a publicação. */
  views: number;
  externalClicks: number;
  /** Oculto pela moderação: só leitura, sem editar nem duplicar (D46). */
  hidden: boolean;
  /** Motivo da última ocultação, quando `hidden`. */
  hiddenReason: string | null;
};

export async function getProjectPanel(
  access: ProjectAccess,
  now: Date = new Date(),
): Promise<{
  open: PanelOpportunity[];
  closed: PanelOpportunity[];
  inProgressCount: number;
  /** Motivo da ocultação do projeto, quando oculto pela moderação. */
  hiddenReason: string | null;
}> {
  const rows = await db
    .select()
    .from(opportunities)
    .where(
      and(
        eq(opportunities.projectId, access.project.id),
        eq(opportunities.institutionId, access.project.institutionId),
      ),
    );

  const counts = access.membership
    ? await db
        .select({
          opportunityId: applications.opportunityId,
          total: count(),
          inProgress:
            sql<number>`count(*) filter (where ${inArray(applications.status, [...IN_PROGRESS_STATUSES])})`.mapWith(
              Number,
            ),
        })
        .from(applications)
        .innerJoin(opportunities, eq(opportunities.id, applications.opportunityId))
        .where(eq(opportunities.projectId, access.project.id))
        .groupBy(applications.opportunityId)
    : [];
  const countByOpportunity = new Map(counts.map((c) => [c.opportunityId, c.total]));

  // Motivos do projeto e dos processos ocultos numa consulta só.
  const projectHidden = isHidden("PROJECT", access.project.status);
  const hiddenTargets = [
    ...(projectHidden ? [{ targetType: "PROJECT" as const, targetId: access.project.id }] : []),
    ...rows
      .filter((o) => isHidden("OPPORTUNITY", o.status))
      .map((o) => ({ targetType: "OPPORTUNITY" as const, targetId: o.id })),
  ];
  const reasons = hiddenTargets.length
    ? await getHiddenReasons(access.project.institutionId, hiddenTargets)
    : new Map();

  const open: PanelOpportunity[] = [];
  const closed: PanelOpportunity[] = [];
  for (const o of rows) {
    const isOpen = isOpportunityOpen(o, access.project.status, now);
    const item: PanelOpportunity = {
      id: o.id,
      slug: o.slug,
      title: o.title,
      deadlineAt: o.deadlineAt,
      // Projeto inativo com processo ainda em andamento: sem data de encerramento (spec §6.3).
      closedOn: isOpen ? null : closedOnDate(o, now),
      vacanciesCount: o.vacanciesCount ?? 1,
      hasExternalUrl: o.externalUrl !== null,
      internalSelectionEnabled: o.internalSelectionEnabled,
      applicationsCount: countByOpportunity.get(o.id) ?? 0,
      views: o.viewsCount,
      externalClicks: o.externalClicksCount,
      hidden: isHidden("OPPORTUNITY", o.status),
      hiddenReason: reasons.get(`OPPORTUNITY:${o.id}`) ?? null,
    };
    (isOpen ? open : closed).push(item);
  }
  // Contínuos (sem prazo) no fim dos abertos.
  const deadlineTime = (d: Date | null) => d?.getTime() ?? Number.POSITIVE_INFINITY;
  open.sort((a, b) => deadlineTime(a.deadlineAt) - deadlineTime(b.deadlineAt));
  closed.sort((a, b) => {
    if (a.closedOn && b.closedOn) {
      const diff = b.closedOn.getTime() - a.closedOn.getTime();
      if (diff !== 0) return diff;
    } else if (a.closedOn || b.closedOn) {
      return a.closedOn ? -1 : 1; // sem data de encerramento por último
    }
    return (b.deadlineAt?.getTime() ?? 0) - (a.deadlineAt?.getTime() ?? 0);
  });
  return {
    open,
    closed,
    inProgressCount: counts.reduce((sum, c) => sum + c.inProgress, 0),
    hiddenReason: projectHidden ? (reasons.get(`PROJECT:${access.project.id}`) ?? null) : null,
  };
}

export async function listMembers(
  access: ProjectAccess,
): Promise<Array<{ userId: string; name: string; email: string; role: ProjectRole }>> {
  return db
    .select({ userId: users.id, name: users.name, email: users.email, role: projectMembers.role })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(eq(projectMembers.projectId, access.project.id))
    .orderBy(sql`(${projectMembers.role} = 'OWNER') desc`, asc(users.name));
}

export async function listCourses(institutionId: string): Promise<Array<{ id: string; code: string; name: string }>> {
  return db
    .select({ id: courses.id, code: courses.code, name: courses.name })
    .from(courses)
    .where(eq(courses.institutionId, institutionId))
    .orderBy(asc(courses.name));
}
