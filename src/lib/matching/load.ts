import { asc, eq, inArray } from "drizzle-orm";
import { type Db, db, type Tx } from "@/db";
import { opportunities, opportunityTags, projects, studentProfiles, studentTags, tags } from "@/db/schema";
import { UnauthorizedError } from "@/lib/auth/errors";
import { resolveActiveUser } from "@/lib/auth/guards";
import { getSessionUser } from "@/lib/auth/session";
import { logError } from "@/lib/log";
import type { ProjectCategory } from "@/lib/projects/labels";
import type { ProficiencyLevel } from "@/lib/validation/profile";
import {
  calculateOpportunityMatch,
  hasMatchProfile,
  type MatchOpportunity,
  type MatchResult,
  type MatchStudent,
} from "./engine";

/** Entradas do motor para o aluno; `null` sem perfil utilizável (nenhuma tag, D59). */
export async function loadMatchStudent(userId: string, executor: Db | Tx = db): Promise<MatchStudent | null> {
  const [[row], tagRows] = await Promise.all([
    executor
      .select({
        courseId: studentProfiles.courseId,
        preferredCategories: studentProfiles.preferredCategories,
        prefersPaidScholarship: studentProfiles.prefersPaidScholarship,
      })
      .from(studentProfiles)
      .where(eq(studentProfiles.userId, userId)),
    executor
      .select({ id: tags.id, name: tags.name, relation: studentTags.relationType, level: studentTags.proficiencyLevel })
      .from(studentTags)
      .innerJoin(tags, eq(tags.id, studentTags.tagId))
      .where(eq(studentTags.userId, userId))
      .orderBy(asc(tags.name), asc(tags.id)),
  ]);
  const of = (relation: (typeof tagRows)[number]["relation"]) =>
    tagRows.filter((t) => t.relation === relation).map(({ id, name }) => ({ id, name }));
  const student: MatchStudent = {
    courseId: row?.courseId ?? null,
    preferredCategories: (row?.preferredCategories ?? []) as ProjectCategory[],
    prefersPaidScholarship: row?.prefersPaidScholarship ?? false,
    interests: of("INTEREST"),
    knownSkills: tagRows
      .filter((t) => t.relation === "KNOWN_SKILL")
      .map(({ id, name, level }) => ({ id, name, level: level as ProficiencyLevel })),
    wantToLearn: of("WANT_TO_LEARN"),
  };
  return hasMatchProfile(student) ? student : null;
}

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

/** Entradas do motor para as vagas, em lote. */
export async function loadMatchOpportunities(
  opportunityIds: string[],
  executor: Db | Tx = db,
): Promise<Map<string, MatchOpportunity>> {
  const result = new Map<string, MatchOpportunity>();
  if (opportunityIds.length === 0) return result;
  const [rows, tagRows] = await Promise.all([
    executor
      .select({
        id: opportunities.id,
        category: projects.category,
        scholarshipType: opportunities.scholarshipType,
        targetCourseIds: opportunities.targetCourseIds,
      })
      .from(opportunities)
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .where(inArray(opportunities.id, opportunityIds)),
    executor
      .select({
        opportunityId: opportunityTags.opportunityId,
        relation: opportunityTags.relationType,
        id: tags.id,
        name: tags.name,
      })
      .from(opportunityTags)
      .innerJoin(tags, eq(tags.id, opportunityTags.tagId))
      .where(inArray(opportunityTags.opportunityId, opportunityIds))
      .orderBy(asc(tags.name), asc(tags.id)),
  ]);
  for (const r of rows) {
    result.set(r.id, {
      category: r.category,
      scholarshipType: r.scholarshipType,
      targetCourseIds: r.targetCourseIds,
      themes: [],
      desiredSkills: [],
      developedSkills: [],
    });
  }
  const list = { THEME: "themes", DESIRED_SKILL: "desiredSkills", DEVELOPED_SKILL: "developedSkills" } as const;
  for (const t of tagRows) result.get(t.opportunityId)?.[list[t.relation]].push({ id: t.id, name: t.name });
  return result;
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
