import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, studentProfiles, studentTags, tags } from "@/db/schema";
import type { AuthUser } from "@/lib/auth/guards";
import { fromZodError, ValidationError } from "@/lib/domain-errors";
import type { ProjectCategory } from "@/lib/projects/labels";
import { resolveTagRefs } from "@/lib/tags/service";
import { type ProficiencyLevel, type ProfileData, type ProfileInput, profileSchema } from "@/lib/validation/profile";

const LINK_FIELDS = ["githubUrl", "linkedinUrl", "lattesUrl", "portfolioUrl"] as const;

export type ProfileTag = { id: string; name: string };

export type ProfileView = {
  courseId: string | null;
  currentSemester: number | null;
  preferredCategories: ProjectCategory[];
  prefersPaidScholarship: boolean;
  emailAlertsEnabled: boolean;
  githubUrl: string | null;
  linkedinUrl: string | null;
  lattesUrl: string | null;
  portfolioUrl: string | null;
  onboardingCompleted: boolean;
  interests: ProfileTag[];
  knownSkills: Array<ProfileTag & { level: ProficiencyLevel }>;
  wantToLearn: ProfileTag[];
};

/** Perfil do próprio usuário; sem linha em `student_profiles`, um perfil vazio. */
export async function getProfile(user: AuthUser): Promise<ProfileView> {
  const [[row], tagRows] = await Promise.all([
    db.select().from(studentProfiles).where(eq(studentProfiles.userId, user.id)),
    db
      .select({ id: tags.id, name: tags.name, relation: studentTags.relationType, level: studentTags.proficiencyLevel })
      .from(studentTags)
      .innerJoin(tags, eq(tags.id, studentTags.tagId))
      .where(eq(studentTags.userId, user.id))
      .orderBy(asc(tags.name)),
  ]);
  const of = (relation: (typeof tagRows)[number]["relation"]) =>
    tagRows.filter((t) => t.relation === relation).map(({ id, name }) => ({ id, name }));
  return {
    courseId: row?.courseId ?? null,
    currentSemester: row?.currentSemester ?? null,
    preferredCategories: (row?.preferredCategories ?? []) as ProjectCategory[],
    prefersPaidScholarship: row?.prefersPaidScholarship ?? false,
    emailAlertsEnabled: row?.emailAlertsEnabled ?? false,
    githubUrl: row?.githubUrl ?? null,
    linkedinUrl: row?.linkedinUrl ?? null,
    lattesUrl: row?.lattesUrl ?? null,
    portfolioUrl: row?.portfolioUrl ?? null,
    onboardingCompleted: row?.onboardingCompleted ?? false,
    interests: of("INTEREST"),
    knownSkills: tagRows
      .filter((t) => t.relation === "KNOWN_SKILL")
      .map(({ id, name, level }) => ({ id, name, level: level as ProficiencyLevel })),
    wantToLearn: of("WANT_TO_LEARN"),
  };
}

/**
 * Grava o perfil inteiro do usuário da sessão (o id nunca vem do cliente) e marca o onboarding como feito.
 * As listas de tags são trocadas numa transação; tags do perfil não mexem em `usage_count` (D58).
 */
export async function saveProfile(user: AuthUser, input: ProfileInput, opts: { now?: Date } = {}): Promise<void> {
  const now = opts.now ?? new Date();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) throw fromZodError(parsed.error);
  const data = parsed.data;

  if (data.courseId) {
    const [course] = await db
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.id, data.courseId), eq(courses.institutionId, user.institutionId)));
    if (!course) throw new ValidationError({ courseId: ["Escolha o seu curso."] });
  }

  await db.transaction(async (tx) => {
    const ctx = { institutionId: user.institutionId, userId: user.id };
    // Em sequência: a transação usa uma conexão só.
    const interestIds = await resolveTagRefs(tx, ctx, data.interests);
    const knownIds = await resolveTagRefs(
      tx,
      ctx,
      data.knownSkills.map((s) => s.tag),
    );
    const wantIds = await resolveTagRefs(tx, ctx, data.wantToLearn);

    // Id e nome da mesma tag numa lista resolvem para o mesmo id: fica a primeira ocorrência.
    const rows = new Map<string, typeof studentTags.$inferInsert>();
    const add = (tagId: string, relationType: "INTEREST" | "KNOWN_SKILL" | "WANT_TO_LEARN", level = 1) => {
      const key = `${relationType}:${tagId}`;
      if (!rows.has(key)) rows.set(key, { userId: user.id, tagId, relationType, proficiencyLevel: level });
    };
    for (const id of interestIds) add(id, "INTEREST");
    for (const [i, id] of knownIds.entries()) add(id, "KNOWN_SKILL", data.knownSkills[i].level);
    for (const id of wantIds) add(id, "WANT_TO_LEARN");

    // Link ausente da entrada fica como está (o onboarding não os envia); vazio apaga.
    const links = Object.fromEntries(
      LINK_FIELDS.filter((f) => input[f] !== undefined).map((f) => [f, data[f]]),
    ) as Partial<Pick<ProfileData, (typeof LINK_FIELDS)[number]>>;
    const profile = {
      courseId: data.courseId,
      currentSemester: data.currentSemester,
      preferredCategories: data.preferredCategories,
      prefersPaidScholarship: data.prefersPaidScholarship,
      emailAlertsEnabled: data.emailAlertsEnabled,
      ...links,
      onboardingCompleted: true,
      updatedAt: now,
    };
    await tx
      .insert(studentProfiles)
      .values({ userId: user.id, ...profile })
      .onConflictDoUpdate({ target: studentProfiles.userId, set: profile });
    await tx.delete(studentTags).where(eq(studentTags.userId, user.id));
    if (rows.size > 0) await tx.insert(studentTags).values([...rows.values()]);
  });
}

/** "Pular por enquanto": o onboarding não volta a ser oferecido, e nada do que já foi gravado muda. */
export async function skipOnboarding(user: AuthUser): Promise<void> {
  await db
    .insert(studentProfiles)
    .values({ userId: user.id, onboardingCompleted: true })
    .onConflictDoUpdate({ target: studentProfiles.userId, set: { onboardingCompleted: true } });
}

/** Descadastro pelo link do e-mail (D64): desliga os alertas; `false` se não havia perfil com eles ligados. */
export async function disableEmailAlerts(userId: string): Promise<boolean> {
  const rows = await db
    .update(studentProfiles)
    .set({ emailAlertsEnabled: false, updatedAt: new Date() })
    .where(and(eq(studentProfiles.userId, userId), eq(studentProfiles.emailAlertsEnabled, true)))
    .returning({ userId: studentProfiles.userId });
  return rows.length > 0;
}
