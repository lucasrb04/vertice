import { asc, eq, inArray } from "drizzle-orm";
import { type Db, db, type Tx } from "@/db";
import { opportunities, opportunityTags, projects, studentProfiles, studentTags, tags } from "@/db/schema";
import type { ProjectCategory } from "@/lib/projects/labels";
import type { ProficiencyLevel } from "@/lib/validation/profile";
import { hasMatchProfile, type MatchOpportunity, type MatchStudent } from "./engine";

// Carregadores das entradas do motor, sem sessão: o script dos alertas (src/jobs) roda fora do Next.js e não
// pode importar next/headers nem o Better-Auth. A versão do visitante fica em `load.ts`.

/** Entradas do motor para vários alunos; fica de fora quem não tem perfil utilizável (nenhuma tag, D59). */
export async function loadMatchStudents(userIds: string[], executor: Db | Tx = db): Promise<Map<string, MatchStudent>> {
  const result = new Map<string, MatchStudent>();
  if (userIds.length === 0) return result;
  const [rows, tagRows] = await Promise.all([
    executor
      .select({
        userId: studentProfiles.userId,
        courseId: studentProfiles.courseId,
        preferredCategories: studentProfiles.preferredCategories,
        prefersPaidScholarship: studentProfiles.prefersPaidScholarship,
      })
      .from(studentProfiles)
      .where(inArray(studentProfiles.userId, userIds)),
    executor
      .select({
        userId: studentTags.userId,
        id: tags.id,
        name: tags.name,
        relation: studentTags.relationType,
        level: studentTags.proficiencyLevel,
      })
      .from(studentTags)
      .innerJoin(tags, eq(tags.id, studentTags.tagId))
      .where(inArray(studentTags.userId, userIds))
      .orderBy(asc(tags.name), asc(tags.id)),
  ]);
  const profiles = new Map(rows.map((r) => [r.userId, r]));
  for (const userId of userIds) {
    const row = profiles.get(userId);
    const mine = tagRows.filter((t) => t.userId === userId);
    const of = (relation: (typeof mine)[number]["relation"]) =>
      mine.filter((t) => t.relation === relation).map(({ id, name }) => ({ id, name }));
    const student: MatchStudent = {
      courseId: row?.courseId ?? null,
      preferredCategories: (row?.preferredCategories ?? []) as ProjectCategory[],
      prefersPaidScholarship: row?.prefersPaidScholarship ?? false,
      interests: of("INTEREST"),
      knownSkills: mine
        .filter((t) => t.relation === "KNOWN_SKILL")
        .map(({ id, name, level }) => ({ id, name, level: level as ProficiencyLevel })),
      wantToLearn: of("WANT_TO_LEARN"),
    };
    if (hasMatchProfile(student)) result.set(userId, student);
  }
  return result;
}

/** Entradas do motor para o aluno; `null` sem perfil utilizável (nenhuma tag, D59). */
export async function loadMatchStudent(userId: string, executor: Db | Tx = db): Promise<MatchStudent | null> {
  return (await loadMatchStudents([userId], executor)).get(userId) ?? null;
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
