import { pathToFileURL } from "node:url";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { closeDb, db, type Tx } from "@/db";
import { DEMO_OWNER_EMAIL, DEMO_STUDENT_EMAIL } from "@/db/demo-accounts";
import {
  applicationEvents,
  applications,
  courses,
  externalApplicationMarks,
  opportunities,
  opportunityTags,
  projectMembers,
  projects,
  savedOpportunities,
  studentProfiles,
  studentTags,
  tags,
  users,
} from "@/db/schema";
import { rebuildSearch } from "@/db/search-rebuild";
import { normalizeTagSlug } from "@/lib/search/tags";
import { getDefaultInstitution } from "@/lib/tenant";
import { deadlineFromDay, todayInSaoPaulo } from "@/lib/time";

export { DEMO_OWNER_EMAIL, DEMO_STUDENT_EMAIL };

type ProjectValues = typeof projects.$inferInsert;
type OpportunityValues = typeof opportunities.$inferInsert;
type TagRelation = (typeof opportunityTags.$inferInsert)["relationType"];

type DemoProject = Omit<ProjectValues, "institutionId" | "contactEmail"> & { slug: `demo-${string}` };

const DEMO_PROJECTS: DemoProject[] = [
  {
    slug: "demo-laboratorio-robotica",
    name: "Demo Laboratório de Robótica Móvel",
    acronym: "DLRM",
    shortDescription: "Grupo fictício de pesquisa em navegação autônoma e visão computacional.",
    description:
      "Projeto **fictício**, criado só para demonstrar a vitrine.\n\nO grupo trabalha com:\n\n- navegação autônoma em ambientes internos;\n- visão computacional embarcada;\n- simulação com ROS.\n\nMais detalhes na [página de exemplo](https://example.org/demo-robotica).",
    category: "SCIENTIFIC_INIT",
    institute: "IESTI",
    advisorName: "Prof.ª Demo Almeida",
    websiteUrl: "https://example.org/demo-robotica",
    instagramUrl: "https://www.instagram.com/demo.robotica",
    hasInstitutionalBadge: true,
    status: "ACTIVE",
  },
  {
    slug: "demo-equipe-off-road",
    name: "Demo Equipe de Veículos Off-Road",
    acronym: "DEOR",
    shortDescription: "Equipe fictícia de competição que projeta e constrói um protótipo off-road.",
    description: "Projeto **fictício**. A equipe divide o trabalho em suspensão, powertrain, eletrônica e gestão.",
    category: "SPECIAL_PROJECT",
    institute: "IMC",
    advisorName: "Prof. Demo Ribeiro",
    hasInstitutionalBadge: false,
    status: "ACTIVE",
  },
  {
    slug: "demo-fisica-na-escola",
    name: "Demo Física na Escola",
    acronym: "DFE",
    shortDescription: "Projeto de extensão fictício que leva experimentos de Física a escolas públicas da cidade.",
    description:
      "Projeto **fictício**, criado só para demonstrar a vitrine.\n\nToda semana, estudantes montam experimentos simples com turmas do ensino médio e preparam o material das oficinas. Não é preciso experiência: a equipe ensina.",
    category: "EXTENSION",
    institute: "IFQ",
    advisorName: "Prof.ª Demo Carvalho",
    hasInstitutionalBadge: true,
    status: "ACTIVE",
  },
  {
    slug: "demo-grupo-fisica-materiais",
    name: "Demo Grupo de Física de Materiais",
    acronym: "DGFM",
    shortDescription: "Grupo fictício de pesquisa em caracterização de materiais e simulação numérica.",
    description:
      "Projeto **fictício**. O grupo mede propriedades de filmes finos e compara os resultados com simulações.",
    category: "SCIENTIFIC_INIT",
    institute: "IFQ",
    advisorName: "Prof. Demo Souza",
    hasInstitutionalBadge: false,
    status: "ACTIVE",
  },
  {
    slug: "demo-extensao-digital",
    name: "Demo Extensão Digital",
    shortDescription: "Projeto de extensão fictício, já arquivado, de oficinas de informática.",
    category: "EXTENSION",
    institute: "IEPG",
    hasInstitutionalBadge: false,
    status: "ARCHIVED",
  },
];

type DemoOpportunity = Omit<
  OpportunityValues,
  "institutionId" | "projectId" | "deadlineAt" | "closedAt" | "targetCourseIds"
> & {
  slug: `demo-${string}`;
  projectSlug: DemoProject["slug"];
  /** Datas relativas a hoje, em dias; negativo é passado. */
  deadlineInDays: number;
  closedDaysAgo?: number;
  schedule?: { opens: number; interviews?: [number, number]; result?: number; activities?: number };
  courseCodes?: string[];
  tagNames?: Partial<Record<TagRelation, string[]>>;
};

const EDITAL = "https://example.org/demo-edital.pdf";

const DEMO_OPPORTUNITIES: DemoOpportunity[] = [
  {
    slug: "demo-bolsista-visao-computacional",
    projectSlug: "demo-laboratorio-robotica",
    title: "Demo Bolsista de visão computacional",
    description:
      "Processo **fictício** para demonstrar a página pública.\n\nAtividades:\n\n1. treinar modelos de detecção;\n2. integrar os modelos ao robô;\n3. escrever relatórios.\n\nO [edital de exemplo](https://example.org/demo-edital.pdf) traz os detalhes.",
    roleArea: "Visão computacional",
    externalUrl: EDITAL,
    scholarshipType: "PAID",
    fundingAgency: "Demo Fomento",
    scholarshipValueCents: 70_000,
    weeklyHours: 12,
    vacanciesCount: 2,
    minSemester: 3,
    maxSemester: 8,
    deadlineInDays: 21,
    schedule: { opens: -3, interviews: [24, 26], result: 30, activities: 45 },
    availabilityRequirement: "Terças e quintas à tarde",
    noOtherScholarship: true,
    courseCodes: ["CCO", "ECO", "ECA"],
    tagNames: {
      THEME: ["Inteligência Artificial", "Robótica"],
      DESIRED_SKILL: ["Python", "ROS"],
      DEVELOPED_SKILL: ["Redação Científica"],
    },
  },
  {
    slug: "demo-iniciacao-navegacao-autonoma",
    projectSlug: "demo-laboratorio-robotica",
    title: "Demo Iniciação científica em navegação autônoma",
    description: "Processo fictício com prazo curto, para mostrar o destaque de prazo próximo.",
    roleArea: "Navegação",
    externalUrl: EDITAL,
    scholarshipType: "BOTH",
    fundingAgency: "Demo Fomento",
    weeklyHours: 20,
    vacanciesCount: 1,
    minSemester: 5,
    deadlineInDays: 5,
    tagNames: { THEME: ["Robótica"], DESIRED_SKILL: ["C++", "ROS"] },
  },
  {
    slug: "demo-projetista-suspensao",
    projectSlug: "demo-equipe-off-road",
    title: "Demo Projetista de suspensão",
    description: "Processo fictício, voluntário e aberto a todos os cursos.",
    roleArea: "Suspensão",
    externalUrl: EDITAL,
    scholarshipType: "VOLUNTARY",
    weeklyHours: 8,
    vacanciesCount: 4,
    deadlineInDays: 30,
    tagNames: { THEME: ["Automobilística"], DESIRED_SKILL: ["SolidWorks"] },
  },
  {
    slug: "demo-abertura-futura",
    projectSlug: "demo-laboratorio-robotica",
    title: "Demo Abertura futura",
    description: "Processo fictício com inscrições que ainda vão abrir, para mostrar o selo de abertura.",
    roleArea: "Robótica",
    externalUrl: EDITAL,
    scholarshipType: "VOLUNTARY",
    weeklyHours: 6,
    vacanciesCount: 1,
    status: "OPEN",
    deadlineInDays: 30,
    schedule: { opens: 10 },
    tagNames: { THEME: ["Robótica"] },
  },
  {
    slug: "demo-eletronica-embarcada",
    projectSlug: "demo-equipe-off-road",
    title: "Demo Eletrônica embarcada",
    description: "Processo fictício já encerrado, para mostrar o aviso e os processos anteriores.",
    roleArea: "Eletrônica",
    externalUrl: EDITAL,
    scholarshipType: "VOLUNTARY",
    weeklyHours: 8,
    vacanciesCount: 2,
    status: "CLOSED",
    deadlineInDays: -5,
    closedDaysAgo: 10,
    tagNames: { THEME: ["Sistemas Embarcados"], DESIRED_SKILL: ["C", "Design de PCB"] },
  },
  {
    slug: "demo-monitor-experimentos-fisica",
    projectSlug: "demo-fisica-na-escola",
    title: "Demo Monitor de experimentos de Física",
    description:
      "Processo **fictício**, voluntário e aberto desde o primeiro período.\n\nAtividades:\n\n1. montar os experimentos com a equipe;\n2. acompanhar as oficinas nas escolas;\n3. registrar o que funcionou.",
    roleArea: "Oficinas",
    externalUrl: EDITAL,
    scholarshipType: "VOLUNTARY",
    weeklyHours: 4,
    vacanciesCount: 6,
    deadlineInDays: 25,
    schedule: { opens: -2, result: 30, activities: 35 },
    availabilityRequirement: "Uma manhã por semana",
    courseCodes: ["FIS", "MAT", "QUI"],
    tagNames: { THEME: ["Física Aplicada"], DEVELOPED_SKILL: ["Gestão de Pessoas"] },
  },
  {
    slug: "demo-ic-fisica-materiais",
    projectSlug: "demo-grupo-fisica-materiais",
    title: "Demo Iniciação científica em física de materiais",
    description:
      "Processo **fictício** com bolsa e prazo curto.\n\nA pessoa bolsista ajuda nas medidas do laboratório e escreve os scripts de análise dos dados.",
    roleArea: "Caracterização de materiais",
    externalUrl: EDITAL,
    scholarshipType: "PAID",
    fundingAgency: "Demo Fomento",
    scholarshipValueCents: 70_000,
    weeklyHours: 20,
    vacanciesCount: 1,
    minSemester: 2,
    deadlineInDays: 4,
    schedule: { opens: -10, interviews: [6, 7], result: 10, activities: 20 },
    noOtherScholarship: true,
    courseCodes: ["FIS", "EMAT"],
    tagNames: {
      THEME: ["Física Aplicada"],
      DESIRED_SKILL: ["Python", "MATLAB"],
      DEVELOPED_SKILL: ["Redação Científica"],
    },
  },
  {
    slug: "demo-monitor-divulgacao-cientifica",
    projectSlug: "demo-fisica-na-escola",
    title: "Demo Monitor de divulgação científica",
    description:
      "Processo **fictício** com seleção pela plataforma: a inscrição é feita aqui e a equipe acompanha os candidatos no Vértice.",
    roleArea: "Divulgação",
    internalSelectionEnabled: true,
    customQuestion: "Conte uma experiência sua explicando algo de ciência para alguém.",
    scholarshipType: "VOLUNTARY",
    weeklyHours: 6,
    vacanciesCount: 2,
    deadlineInDays: 18,
    tagNames: { THEME: ["Física Aplicada"], DESIRED_SKILL: ["Marketing Digital"] },
  },
  {
    slug: "demo-monitor-oficinas",
    projectSlug: "demo-extensao-digital",
    title: "Demo Monitor de oficinas",
    description: "Processo fictício de um projeto arquivado.",
    externalUrl: EDITAL,
    scholarshipType: "VOLUNTARY",
    vacanciesCount: 3,
    status: "CLOSED",
    deadlineInDays: -40,
    closedDaysAgo: 40,
  },
];

type ApplicationStatus = NonNullable<(typeof applications.$inferInsert)["status"]>;
type StudentTagRelation = (typeof studentTags.$inferInsert)["relationType"];

type DemoPerson = {
  email: string;
  name: string;
  courseCode: string;
  semester: number;
  /** Candidatura no processo com seleção pela plataforma, na etapa em que o seed a deixa. */
  status: ApplicationStatus;
  answer: string;
  feedback?: string;
};

const DEMO_SELECTION_SLUG = "demo-monitor-divulgacao-cientifica";

const DEMO_PEOPLE: DemoPerson[] = [
  {
    email: DEMO_STUDENT_EMAIL,
    name: "Demo Estudante",
    courseCode: "FIS",
    semester: 3,
    status: "APPLIED",
    answer: "Explico os experimentos da feira de ciências da minha antiga escola para os visitantes.",
  },
  {
    email: "demo.candidato.1@unifei.edu.br",
    name: "Demo Ana Lima",
    courseCode: "FIS",
    semester: 5,
    status: "IN_REVIEW",
    answer: "Fui monitora de Física 1 e preparei listas com exemplos do dia a dia.",
  },
  {
    email: "demo.candidato.2@unifei.edu.br",
    name: "Demo Bruno Costa",
    courseCode: "MAT",
    semester: 2,
    status: "INTERVIEW",
    answer: "Gravo vídeos curtos explicando problemas de olimpíada de matemática.",
  },
  {
    email: "demo.candidato.3@unifei.edu.br",
    name: "Demo Carla Mendes",
    courseCode: "QUI",
    semester: 4,
    status: "APPLIED",
    answer: "Ajudei a montar a mostra de química do campus no ano passado.",
  },
  {
    email: "demo.candidato.4@unifei.edu.br",
    name: "Demo Diego Rocha",
    courseCode: "EME",
    semester: 7,
    status: "REJECTED",
    answer: "Dou aulas particulares de Física para o vestibular.",
    feedback: "Obrigada pelo interesse! Neste semestre os horários das oficinas não batem com os seus.",
  },
];

/** Perfil da estudante demo: casa com a IC de (b) (D67). */
const DEMO_STUDENT_PROFILE = {
  prefersPaidScholarship: true,
  preferredCategories: ["SCIENTIFIC_INIT", "EXTENSION"],
  tags: {
    INTEREST: ["Física Aplicada"],
    KNOWN_SKILL: ["Python", "MATLAB"],
    WANT_TO_LEARN: ["Redação Científica"],
  } satisfies Record<StudentTagRelation, string[]>,
  savedSlug: "demo-ic-fisica-materiais",
};

/** Busca que não pode falhar: curso, tag ou slug renomeado no seed-data dá um erro com o nome, e não um nulo no banco. */
function must<V>(map: Map<string, V>, key: string): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Seed de demonstração: "${key}" não existe (seed-data mudou?).`);
  return value;
}

/**
 * Estudante demo e candidatos fictícios. Reaplicar volta ao estado inicial: perfil, tags, etapa e resposta das
 * candidaturas e o histórico são regravados.
 */
async function seedDemoPeople(
  tx: Tx,
  ctx: {
    institutionId: string;
    ownerId: string;
    now: Date;
    opportunityIds: Map<string, string>;
    courseIdByCode: Map<string, string>;
    tagIdBySlug: Map<string, string>;
  },
): Promise<void> {
  const selectionId = must(ctx.opportunityIds, DEMO_SELECTION_SLUG);
  const savedId = must(ctx.opportunityIds, DEMO_STUDENT_PROFILE.savedSlug);
  const hoursAgo = (h: number) => new Date(ctx.now.getTime() - h * 3_600_000);
  for (const [index, person] of DEMO_PEOPLE.entries()) {
    const [user] = await tx
      .insert(users)
      .values({ institutionId: ctx.institutionId, name: person.name, email: person.email, emailVerified: true })
      .onConflictDoUpdate({ target: users.email, set: { name: person.name } })
      .returning({ id: users.id });
    const userId = user!.id;
    const isStudent = person.email === DEMO_STUDENT_EMAIL;

    const profile = {
      courseId: must(ctx.courseIdByCode, person.courseCode),
      currentSemester: person.semester,
      prefersPaidScholarship: isStudent && DEMO_STUDENT_PROFILE.prefersPaidScholarship,
      preferredCategories: isStudent ? DEMO_STUDENT_PROFILE.preferredCategories : [],
      onboardingCompleted: true,
      emailAlertsEnabled: false,
    };
    await tx
      .insert(studentProfiles)
      .values({ userId, ...profile })
      .onConflictDoUpdate({ target: studentProfiles.userId, set: { ...profile, updatedAt: ctx.now } });

    if (isStudent) {
      await tx.delete(studentTags).where(eq(studentTags.userId, userId));
      await tx.insert(studentTags).values(
        Object.entries(DEMO_STUDENT_PROFILE.tags).flatMap(([relationType, names]) =>
          names.map((name) => ({
            userId,
            tagId: must(ctx.tagIdBySlug, normalizeTagSlug(name)),
            relationType: relationType as StudentTagRelation,
            proficiencyLevel: relationType === "KNOWN_SKILL" ? 2 : 1,
          })),
        ),
      );
      await tx.insert(savedOpportunities).values({ userId, opportunityId: savedId }).onConflictDoNothing();
    }
    // O que um ensaio deixou (outras candidaturas, salvos e marcações) sai: o seed volta ao estado inicial.
    await tx
      .delete(applications)
      .where(and(eq(applications.userId, userId), ne(applications.opportunityId, selectionId)));
    await tx
      .delete(savedOpportunities)
      .where(
        isStudent
          ? and(eq(savedOpportunities.userId, userId), ne(savedOpportunities.opportunityId, savedId))
          : eq(savedOpportunities.userId, userId),
      );
    await tx.delete(externalApplicationMarks).where(eq(externalApplicationMarks.userId, userId));

    // Horários explícitos e escalonados: com o `now()` da transação, candidaturas e eventos empatariam e o histórico
    // do card sairia em ordem aleatória (o desempate é o id).
    const appliedAt = hoursAgo(12 - 2 * index);
    const movedAt = hoursAgo(1);

    const values = {
      status: person.status,
      answerText: person.answer,
      organizerFeedback: person.feedback ?? null,
      updatedByUserId: person.status === "APPLIED" ? null : ctx.ownerId,
    };
    const [application] = await tx
      .insert(applications)
      .values({ opportunityId: selectionId, userId, ...values, createdAt: appliedAt, updatedAt: ctx.now })
      .onConflictDoUpdate({
        target: [applications.opportunityId, applications.userId],
        set: { ...values, createdAt: appliedAt, updatedAt: ctx.now },
      })
      .returning({ id: applications.id });
    const applicationId = application!.id;
    await tx.delete(applicationEvents).where(eq(applicationEvents.applicationId, applicationId));
    await tx
      .insert(applicationEvents)
      .values({ applicationId, fromStatus: null, toStatus: "APPLIED", actorUserId: userId, createdAt: appliedAt });
    if (person.status !== "APPLIED") {
      await tx.insert(applicationEvents).values({
        applicationId,
        fromStatus: "APPLIED",
        toStatus: person.status,
        message: person.feedback ?? null,
        actorUserId: ctx.ownerId,
        createdAt: movedAt,
      });
    }
  }
}

/** Só host local: o seed cria dados fictícios e não pode apontar para um banco compartilhado. */
export function isLocalDatabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    // `?host=` e `?hostaddr=` fazem o driver ignorar o host da URL.
    if (parsed.searchParams.has("host") || parsed.searchParams.has("hostaddr")) return false;
    return ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

/** Popula a vitrine com dados fictícios. Exige `pnpm db:seed` antes; nunca roda em produção. */
export async function runDemoSeed(now: Date = new Date()): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("O seed de demonstração não roda em produção.");
  }
  if (!isLocalDatabaseUrl(process.env.DATABASE_URL ?? "")) {
    throw new Error("O seed de demonstração só roda contra um banco local.");
  }
  const institution = await getDefaultInstitution();
  const institutionId = institution.id;

  const dayIn = (days: number) => {
    const d = new Date(`${todayInSaoPaulo(now)}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };

  await db.transaction(async (tx) => {
    const [owner] = await tx
      .insert(users)
      .values({ institutionId, name: "Demo Vértice", email: DEMO_OWNER_EMAIL, emailVerified: true })
      .onConflictDoUpdate({ target: users.email, set: { name: "Demo Vértice" } })
      .returning({ id: users.id });

    const projectIds = new Map<string, string>();
    for (const project of DEMO_PROJECTS) {
      const values = { ...project, institutionId, contactEmail: DEMO_OWNER_EMAIL };
      const [row] = await tx
        .insert(projects)
        .values(values)
        .onConflictDoUpdate({
          target: [projects.institutionId, projects.slug],
          set: { ...values, updatedAt: now },
        })
        .returning({ id: projects.id });
      projectIds.set(project.slug, row!.id);
      await tx
        .insert(projectMembers)
        .values({ projectId: row!.id, userId: owner!.id, role: "OWNER" })
        .onConflictDoNothing();
    }

    const courseRows = await tx
      .select({ id: courses.id, code: courses.code })
      .from(courses)
      .where(eq(courses.institutionId, institutionId));
    const courseIdByCode = new Map(courseRows.map((c) => [c.code, c.id]));

    const tagRows = await tx
      .select({ id: tags.id, slug: tags.normalizedSlug })
      .from(tags)
      .where(eq(tags.institutionId, institutionId));
    const tagIdBySlug = new Map(tagRows.map((t) => [t.slug, t.id]));

    const opportunityIds = new Map<string, string>();
    const usedTagIds = new Set<string>();
    for (const demo of DEMO_OPPORTUNITIES) {
      const { projectSlug, deadlineInDays, closedDaysAgo, schedule, courseCodes = [], tagNames = {}, ...fields } = demo;
      const values: OpportunityValues = {
        ...fields,
        institutionId,
        projectId: must(projectIds, projectSlug),
        deadlineAt: deadlineFromDay(dayIn(deadlineInDays)),
        closedAt: closedDaysAgo === undefined ? null : deadlineFromDay(dayIn(-closedDaysAgo)),
        targetCourseIds: courseCodes.map((code) => must(courseIdByCode, code)),
        applicationsOpenOn: schedule ? dayIn(schedule.opens) : null,
        interviewStartsOn: schedule?.interviews ? dayIn(schedule.interviews[0]) : null,
        interviewEndsOn: schedule?.interviews ? dayIn(schedule.interviews[1]) : null,
        resultOn: schedule?.result === undefined ? null : dayIn(schedule.result),
        activitiesStartOn: schedule?.activities === undefined ? null : dayIn(schedule.activities),
      };
      const [row] = await tx
        .insert(opportunities)
        .values(values)
        .onConflictDoUpdate({
          target: [opportunities.institutionId, opportunities.slug],
          set: { ...values, updatedAt: now },
        })
        .returning({ id: opportunities.id });
      opportunityIds.set(demo.slug, row!.id);

      await tx.delete(opportunityTags).where(eq(opportunityTags.opportunityId, row!.id));
      const links = Object.entries(tagNames).flatMap(([relationType, names]) =>
        names.map((name) => ({
          opportunityId: row!.id,
          tagId: must(tagIdBySlug, normalizeTagSlug(name)),
          relationType: relationType as TagRelation,
        })),
      );
      if (links.length > 0) await tx.insert(opportunityTags).values(links);
      for (const link of links) usedTagIds.add(link.tagId);
    }

    if (usedTagIds.size > 0) {
      await tx
        .update(tags)
        .set({
          usageCount: sql`(select count(distinct ot.opportunity_id)::int from opportunity_tags ot where ot.tag_id = ${tags.id})`,
        })
        .where(inArray(tags.id, [...usedTagIds]));
    }

    await seedDemoPeople(tx, { institutionId, ownerId: owner!.id, now, opportunityIds, courseIdByCode, tagIdBySlug });
  });

  await rebuildSearch(institutionId);
}

const isDirectRun = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  runDemoSeed()
    .then(() => console.log("Seed de demonstração concluído."))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => closeDb());
}
