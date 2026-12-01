import { and, asc, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import { courses, opportunities, opportunityTags, projectMembers, projects, searchDocuments, tags } from "@/db/schema";
import { calculateOpportunityMatch, type MatchResult, type MatchStudent } from "@/lib/matching/engine";
import { loadMatchOpportunities } from "@/lib/matching/inputs";
import { closedOnDate, isOpportunityOpen, openOpportunitySql } from "@/lib/opportunities/status";
import type { ProjectCategory, ScholarshipType } from "@/lib/projects/labels";
import {
  groupTsQuery,
  planSearch,
  type SearchPlan,
  type TermGroup,
  wholeWordRegex,
  wordStartRegex,
} from "@/lib/search/query";
import { deadlineFromDay, todayInSaoPaulo } from "@/lib/time";
import { PROJECT_CATEGORIES } from "@/lib/validation/project";
import { plainTextExcerpt } from "./labels";
import { defaultSort, type VitrineParams } from "./search-params";

export { normalizeQuery } from "@/lib/search/corrector";

export const PAGE_SIZE = 12;
/** Teto de candidatos da ordenação por compatibilidade, calculada em memória (D13, D61). */
export const MATCH_SORT_MAX = 500;
const MAX_CARD_TAGS = 4;
const SIMILARITY_THRESHOLD = 0.4;

export type PublicCard = {
  id: string;
  slug: string;
  title: string;
  projectName: string;
  projectAcronym: string | null;
  projectSlug: string;
  category: ProjectCategory;
  verified: boolean;
  scholarshipType: ScholarshipType;
  fundingAgency: string | null;
  scholarshipValueCents: number | null;
  weeklyHours: number | null;
  minSemester: number | null;
  maxSemester: number | null;
  courseCount: number;
  /** Texto puro do começo da descrição, para o card. */
  excerpt: string;
  publishedAt: Date;
  internalSelectionEnabled: boolean;
  hasExternalUrl: boolean;
  /** Nulo = inscrições contínuas (D69). */
  deadlineAt: Date | null;
  applicationsOpenOn: string | null;
  isOpen: boolean;
  closedOn: Date | null;
  tags: string[];
  /** Compatibilidade com o perfil de quem vê (D59); só em processo aberto e para quem tem perfil. */
  match: MatchResult | null;
};

/**
 * Visível ao público: fora de revisão, em projeto ativo ou arquivado. Exige join com `projects`.
 * Quem muda estes status por moderação é `src/lib/moderation/service.ts`, que reindexa os documentos
 * e reconstrói o vocabulário de busca.
 */
export function publicOpportunitySql(): SQL {
  return sql`${opportunities.status} <> 'UNDER_REVIEW' AND ${projects.status} IN ('ACTIVE', 'ARCHIVED')`;
}

// ---------- busca ----------

const norm = (col: SQL | unknown) => sql`lower(unaccent(${col}))`;

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const anyOf = (parts: SQL[]) => sql`(${sql.join(parts, sql` OR `)})`;
const allOf = (parts: SQL[]) => (parts.length ? sql`(${sql.join(parts, sql` AND `)})` : sql`false`);

const hasTag = (test: (name: SQL) => SQL) => sql`exists (
  select 1 from opportunity_tags ot join tags t on t.id = ot.tag_id
  where ot.opportunity_id = ${opportunities.id} and ${test(norm(sql`t.name`))}
)`;

/** Só para processo ainda sem documento: depois de indexado, quem trata erro é o corretor. */
function unindexedSimilarity(q: string): SQL[] {
  // Similaridade só vale com 4+ letras: termos curtos casam quase tudo (spec §5.4).
  if ((q.match(/[a-z]/g)?.length ?? 0) < 4) return [];
  const similar = (col: unknown) => sql`word_similarity(${q}::text, ${norm(col)}) > ${SIMILARITY_THRESHOLD}`;
  const similarTag = hasTag((name) => sql`word_similarity(${q}::text, ${name}) > ${SIMILARITY_THRESHOLD}`);
  return [
    sql`(${searchDocuments.opportunityId} IS NULL AND ${anyOf([similar(opportunities.title), similar(projects.name), similarTag])})`,
  ];
}

/**
 * Único ponto de verdade do predicado e da ordem de relevância; usado em itens e total.
 * Exige left join com `search_documents`: processo sem documento segue achável por LIKE.
 */
function searchSql(plan: SearchPlan): { where: SQL; order: SQL[] } {
  const { groups, literal, phrase } = plan;
  // Uma ou duas letras por LIKE casariam quase tudo: `ic` em "científica", `de` em "desenvolvimento".
  const contains = (text: string) => (col: SQL) =>
    /^[a-z]{1,2}$/.test(text) ? sql`${col} ~ ${wholeWordRegex(text)}` : sql`${col} LIKE ${`%${escapeLike(text)}%`}`;
  // A consulta digitada, só de letras, exige início de palavra (`arte` não casa `Duarte`). Entre aspas vale `contains`.
  const typedText = (text: string) => (col: SQL) =>
    /^[a-z ]{3,}$/.test(text) ? sql`${col} ~ ${wordStartRegex(text)}` : contains(text)(col);
  const inHead = (test: (col: SQL) => SQL) =>
    anyOf([test(norm(opportunities.title)), test(norm(projects.acronym)), hasTag(test)]);
  const inDocument = (test: (col: SQL) => SQL) =>
    anyOf([
      inHead(test),
      test(norm(opportunities.roleArea)),
      test(norm(projects.name)),
      test(norm(projects.advisorName)),
      test(norm(opportunities.description)),
    ]);

  const document = sql`${searchDocuments.document}`;
  const titleAndTags = sql`ts_filter(${document}, '{a}')`;
  /** Stopword é tsquery vazio: não exige nada, nem ao pedir todos os termos. */
  const matches = (g: TermGroup, vector: SQL, like: (test: (col: SQL) => SQL) => SQL, stopwordPasses: boolean) => {
    const parts = g.like.map((text) => like(contains(text)));
    if (g.fts.length) {
      const query = groupTsQuery(g);
      parts.push(sql`${vector} @@ ${query}`);
      if (stopwordPasses) parts.push(sql`numnode(${query}) = 0`);
    }
    return anyOf(parts);
  };
  const someTerm = (list: TermGroup[]) => list.map((g) => matches(g, document, inDocument, false));

  const literalMatch = inDocument(typedText(literal));
  const where = anyOf([
    literalMatch,
    ...(phrase === literal ? [] : [inDocument(typedText(phrase))]),
    ...someTerm(groups),
    ...unindexedSimilarity(literal),
  ]);

  const whole = [...new Set([phrase, literal])].map(wholeWordRegex);
  const wholeText = (col: SQL) => anyOf(whole.map((regex) => sql`${col} ~ ${regex}`));
  // Mais de uma palavra: todas inteiras no título seguem antes da expressão achada só na descrição.
  const wordsInHead = allOf(phrase.split(" ").map((word) => inHead((col) => sql`${col} ~ ${wholeWordRegex(word)}`)));
  const allInHead = allOf(groups.map((g) => matches(g, titleAndTags, inHead, true)));
  const allInDocument = allOf(groups.map((g) => matches(g, document, inDocument, true)));
  const tier = sql`case
    when ${inHead(wholeText)} then 1
    when ${wordsInHead} then 2
    when ${inDocument(wholeText)} then 3
    when ${allInHead} then 4
    when ${allInDocument} then 5
    else 6 end`;

  const queries = groups.filter((g) => g.fts.length).map(groupTsQuery);
  const rank = queries.length
    ? [sql`coalesce(ts_rank_cd(${document}, ${sql.join(queries, sql` || `)}, 1), 0) desc`]
    : [];

  // Última camada da spec: fica fora das demais para que `casinha`, toda corrigida, ainda ponha `casa` antes de `caso`.
  const typed = [literalMatch, ...someTerm(groups.filter((g) => !g.corrected))];
  const onlyCorrected = plan.corrected ? [sql`case when ${anyOf(typed)} then 0 else 1 end`] : [];

  return { where, order: [...onlyCorrected, tier, ...rank] };
}

const CLOSING_DAYS = 7;

/** Último instante de "encerra em 7 dias": 23:59 do 7º dia depois de hoje, em Brasília. */
function closingCutoff(now: Date): Date {
  const [y, m, d] = todayInSaoPaulo(now).split("-").map(Number);
  const day = new Date(Date.UTC(y!, m! - 1, d! + CLOSING_DAYS)).toISOString().slice(0, 10);
  return deadlineFromDay(day);
}

/** Inscrições começam depois de hoje (Brasília); o processo já está aberto, só não recebe ainda. */
function opensLaterSql(now: Date): SQL {
  return sql`(${opportunities.applicationsOpenOn} IS NOT NULL AND ${opportunities.applicationsOpenOn} > ${todayInSaoPaulo(now)}::date)`;
}

function closingSql(now: Date): SQL {
  return sql`(${openOpportunitySql(now)} AND NOT ${opensLaterSql(now)} AND ${opportunities.deadlineAt} <= ${closingCutoff(now).toISOString()}::timestamptz)`;
}

function soonSql(now: Date): SQL {
  return sql`(${openOpportunitySql(now)} AND ${opensLaterSql(now)})`;
}

function filtersSql(
  institutionId: string,
  p: VitrineParams,
  now: Date,
  search: ReturnType<typeof searchSql> | null,
): SQL {
  const conds: SQL[] = [eq(opportunities.institutionId, institutionId), publicOpportunitySql()];
  // "Explorar todos" (D70) traz também os encerrados; as outras abas, só os abertos (D36).
  if (p.situation !== "todos") conds.push(openOpportunitySql(now));
  if (search) conds.push(search.where);
  if (p.categories.length) conds.push(inArray(projects.category, p.categories));
  if (p.situation === "encerrando") conds.push(closingSql(now));
  if (p.situation === "em-breve") conds.push(soonSql(now));
  if (p.scholarship) {
    conds.push(inArray(opportunities.scholarshipType, [p.scholarship, "BOTH"]));
  }
  if (p.course) {
    conds.push(sql`(
      jsonb_array_length(${opportunities.targetCourseIds}) = 0
      OR ${opportunities.targetCourseIds} @> jsonb_build_array((
        select c.id::text from courses c where c.institution_id = ${institutionId} and c.code = ${p.course}
      ))
    )`);
  }
  for (const slug of p.tags) {
    conds.push(sql`exists (
      select 1 from opportunity_tags ot join tags t on t.id = ot.tag_id
      where ot.opportunity_id = ${opportunities.id} and t.institution_id = ${institutionId} and t.normalized_slug = ${slug}
    )`);
  }
  return and(...conds)!;
}

// ---------- cartões ----------

const popularity = sql`(${opportunities.viewsCount} + ${opportunities.externalClicksCount})`;

const cardColumns = {
  id: opportunities.id,
  slug: opportunities.slug,
  title: opportunities.title,
  projectName: projects.name,
  projectAcronym: projects.acronym,
  projectSlug: projects.slug,
  category: projects.category,
  verified: projects.hasInstitutionalBadge,
  scholarshipType: opportunities.scholarshipType,
  fundingAgency: opportunities.fundingAgency,
  scholarshipValueCents: opportunities.scholarshipValueCents,
  weeklyHours: opportunities.weeklyHours,
  minSemester: opportunities.minSemester,
  maxSemester: opportunities.maxSemester,
  courseCount: sql<number>`jsonb_array_length(${opportunities.targetCourseIds})`.mapWith(Number),
  description: opportunities.description,
  createdAt: opportunities.createdAt,
  internalSelectionEnabled: opportunities.internalSelectionEnabled,
  externalUrl: opportunities.externalUrl,
  deadlineAt: opportunities.deadlineAt,
  applicationsOpenOn: opportunities.applicationsOpenOn,
  status: opportunities.status,
  closedAt: opportunities.closedAt,
  projectStatus: projects.status,
};

const RELATION_ORDER = sql`case ot.relation_type when 'THEME' then 0 when 'DESIRED_SKILL' then 1 else 2 end`;

async function fetchCards(opts: {
  where: SQL;
  orderBy: SQL[];
  limit?: number;
  offset?: number;
  now: Date;
  /** `where` ou `orderBy` vindos de `searchSql`. */
  searching?: boolean;
  student?: MatchStudent | null;
}): Promise<PublicCard[]> {
  let q = db
    .select(cardColumns)
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(opts.where)
    .orderBy(...opts.orderBy)
    .$dynamic();
  if (opts.searching) q = q.leftJoin(searchDocuments, eq(searchDocuments.opportunityId, opportunities.id));
  if (opts.limit !== undefined) q = q.limit(opts.limit);
  if (opts.offset) q = q.offset(opts.offset);
  const rows = await q;
  if (rows.length === 0) return [];

  const { rows: tagRows } = await db.execute<{ opportunity_id: string; name: string }>(sql`
    select ot.opportunity_id, t.name
    from opportunity_tags ot join tags t on t.id = ot.tag_id
    where ot.opportunity_id in (${sql.join(
      rows.map((r) => sql`${r.id}`),
      sql`, `,
    )})
    order by ${RELATION_ORDER}, t.name, t.id
  `);
  const byOpp = new Map<string, string[]>();
  for (const t of tagRows) {
    const list = byOpp.get(t.opportunity_id) ?? [];
    if (!list.includes(t.name) && list.length < MAX_CARD_TAGS) list.push(t.name);
    byOpp.set(t.opportunity_id, list);
  }

  const openIds = new Set(rows.filter((r) => isOpportunityOpen(r, r.projectStatus, opts.now)).map((r) => r.id));
  const matchInputs = opts.student ? await loadMatchOpportunities([...openIds]) : new Map();
  const student = opts.student;

  return rows.map((r) => {
    const isOpen = openIds.has(r.id);
    const closedOn = isOpen ? null : closedOnDate(r, opts.now);
    const matchInput = matchInputs.get(r.id);
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      projectName: r.projectName,
      projectAcronym: r.projectAcronym,
      projectSlug: r.projectSlug,
      category: r.category,
      verified: r.verified,
      scholarshipType: r.scholarshipType,
      fundingAgency: r.fundingAgency,
      scholarshipValueCents: r.scholarshipValueCents,
      weeklyHours: r.weeklyHours,
      minSemester: r.minSemester,
      maxSemester: r.maxSemester,
      courseCount: r.courseCount,
      excerpt: plainTextExcerpt(r.description, 180),
      publishedAt: r.createdAt,
      internalSelectionEnabled: r.internalSelectionEnabled,
      hasExternalUrl: !!r.externalUrl,
      deadlineAt: r.deadlineAt,
      applicationsOpenOn: r.applicationsOpenOn,
      isOpen,
      closedOn,
      tags: byOpp.get(r.id) ?? [],
      match: student && matchInput ? calculateOpportunityMatch(student, matchInput) : null,
    };
  });
}

// ---------- contagens das abas e das categorias ----------

/** `closed`/`closedProjects`: encerrados e projetos com encerrado, para "Explorar todos" e o convite (D70). */
export type SituationCounts = { open: number; closing: number; soon: number; closed: number; closedProjects: number };

/** Uma consulta para as abas; `where` vem com abertos e encerrados e sem a aba escolhida. */
async function countSituations(where: SQL, now: Date, searching: boolean): Promise<SituationCounts> {
  const open = openOpportunitySql(now);
  const q = db
    .select({
      open: sql<number>`count(*) filter (where ${open})`.mapWith(Number),
      closing: sql<number>`count(*) filter (where ${closingSql(now)})`.mapWith(Number),
      soon: sql<number>`count(*) filter (where ${soonSql(now)})`.mapWith(Number),
      closed: sql<number>`count(*) filter (where not (${open}))`.mapWith(Number),
      closedProjects: sql<number>`count(distinct ${projects.id}) filter (where not (${open}))`.mapWith(Number),
    })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(where)
    .$dynamic();
  const [row] = await (searching
    ? q.leftJoin(searchDocuments, eq(searchDocuments.opportunityId, opportunities.id))
    : q);
  return row ?? { open: 0, closing: 0, soon: 0, closed: 0, closedProjects: 0 };
}

/**
 * Quando o encerrado encerrou, como `closedOnDate`: o fechamento ou o prazo vencido. Nulo para o que só saiu da lista
 * porque o projeto foi arquivado com prazo futuro (ou sem prazo): esses vão para o fim, com `nulls last`.
 */
function closedKey(now: Date): SQL {
  return sql`coalesce(${opportunities.closedAt}, case when ${opportunities.deadlineAt} <= ${now.toISOString()}::timestamptz then ${opportunities.deadlineAt} end)`;
}

/** Encerrados do encerramento mais recente; abertos empatam (a ordem deles vem do que segue). */
function closedFirstRecent(now: Date): SQL {
  return sql`case when ${openOpportunitySql(now)} then null else ${closedKey(now)} end desc nulls last`;
}

export type ClosedPreviewProject = { id: string; name: string; acronym: string | null; category: ProjectCategory };

/** Até 4 projetos com encerrado que combina com a busca, do encerramento mais recente: os quadrados do convite. */
async function closedPreview(where: SQL, now: Date, searching: boolean): Promise<ClosedPreviewProject[]> {
  const q = db
    .select({ id: projects.id, name: projects.name, acronym: projects.acronym, category: projects.category })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(and(where, sql`not (${openOpportunitySql(now)})`))
    .groupBy(projects.id)
    .orderBy(sql`max(${closedKey(now)}) desc nulls last`, asc(projects.id))
    .limit(4)
    .$dynamic();
  return searching ? q.leftJoin(searchDocuments, eq(searchDocuments.opportunityId, opportunities.id)) : q;
}

/** Quantos processos cada categoria teria; `where` já vem sem o filtro de categoria. */
async function countCategories(where: SQL, searching: boolean): Promise<Record<ProjectCategory, number>> {
  const q = db
    .select({ category: projects.category, n: sql<number>`count(*)`.mapWith(Number) })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(where)
    .groupBy(projects.category)
    .$dynamic();
  const rows = await (searching ? q.leftJoin(searchDocuments, eq(searchDocuments.opportunityId, opportunities.id)) : q);
  const counts = Object.fromEntries(PROJECT_CATEGORIES.map((c) => [c, 0])) as Record<ProjectCategory, number>;
  for (const r of rows) counts[r.category] = r.n;
  return counts;
}

// ---------- lista (/) ----------

/**
 * Ids da página na ordenação por compatibilidade: os candidatos (abertos primeiro, depois os mais recentes, até
 * MATCH_SORT_MAX) são pontuados em memória e ordenados por aberto, score e recência; só então a página é cortada.
 */
async function matchPageIds(opts: {
  where: SQL;
  searching: boolean;
  openRank: SQL;
  recent: SQL[];
  page: number;
  now: Date;
  student: MatchStudent;
}): Promise<string[]> {
  const q = db
    .select({ id: opportunities.id, open: sql<boolean>`${openOpportunitySql(opts.now)}` })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(opts.where)
    .orderBy(opts.openRank, ...opts.recent)
    .limit(MATCH_SORT_MAX)
    .$dynamic();
  const candidates = await (opts.searching
    ? q.leftJoin(searchDocuments, eq(searchDocuments.opportunityId, opportunities.id))
    : q);
  const inputs = await loadMatchOpportunities(candidates.filter((c) => c.open).map((c) => c.id));
  const score = (id: string) => {
    const input = inputs.get(id);
    return input ? calculateOpportunityMatch(opts.student, input).score : -1;
  };
  const ranked = candidates.map((c, i) => ({ id: c.id, open: c.open, score: score(c.id), i }));
  // Estável: no empate, vale a ordem da consulta (abertos e mais recentes primeiro).
  ranked.sort((a, b) => Number(b.open) - Number(a.open) || b.score - a.score || a.i - b.i);
  return ranked.slice((opts.page - 1) * PAGE_SIZE, opts.page * PAGE_SIZE).map((r) => r.id);
}

export async function searchOpportunities(
  institutionId: string,
  params: VitrineParams,
  now: Date = new Date(),
  opts: { student?: MatchStudent | null } = {},
): Promise<{
  items: PublicCard[];
  total: number;
  page: number;
  pageCount: number;
  correction: { original: string; corrected: string } | null;
  situationCounts: SituationCounts;
  categoryCounts: Record<ProjectCategory, number>;
  closedPreview: ClosedPreviewProject[];
}> {
  const plan = await planSearch(institutionId, params.q, { exact: params.exact });
  const search = plan ? searchSql(plan) : null;
  const where = filtersSql(institutionId, params, now, search);

  const countQuery = db
    .select({ total: sql<number>`count(*)`.mapWith(Number) })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(where)
    .$dynamic();
  const [{ total }] = await (search
    ? countQuery.leftJoin(searchDocuments, eq(searchDocuments.opportunityId, opportunities.id))
    : countQuery);

  const student = opts.student ?? null;
  let sort = params.sort;
  if (sort === "match" && !student) sort = defaultSort(params.q);
  if (sort === "relevance" && !search) sort = defaultSort("");
  // Na ordenação por compatibilidade, só os primeiros MATCH_SORT_MAX entram (D61).
  const ranked = sort === "match" ? Math.min(total, MATCH_SORT_MAX) : total;
  const pageCount = Math.max(1, Math.ceil(ranked / PAGE_SIZE));
  const page = Math.min(Math.max(params.page, 1), pageCount);

  const openRank = sql`case when ${openOpportunitySql(now)} then 0 else 1 end`;
  const recent = [desc(opportunities.createdAt), asc(opportunities.id)];
  let order: SQL[];
  switch (sort) {
    case "deadline":
      order = [
        // Abertos pelo prazo (contínuos, sem prazo, no fim deles); depois os encerrados.
        openRank,
        sql`case when ${openOpportunitySql(now)} then ${opportunities.deadlineAt} end asc nulls last`,
        closedFirstRecent(now),
        asc(opportunities.id),
      ];
      break;
    case "popular":
      order = [desc(popularity), ...recent];
      break;
    case "relevance":
      order = [...search!.order, ...recent];
      break;
    default:
      // Em "Explorar todos", os encerrados (depois dos abertos) vão do que encerrou há menos tempo ao mais antigo:
      // a data de cadastro é a mesma em todos os importados.
      order = [closedFirstRecent(now), ...recent];
  }

  let items: PublicCard[] = [];
  if (total && sort === "match") {
    // Encerrados (só em "Explorar todos") empatam no score: vão do encerramento mais recente (D70).
    const pageIds = await matchPageIds({
      where,
      searching: !!search,
      openRank,
      recent: [closedFirstRecent(now), ...recent],
      page,
      now,
      student: student!,
    });
    const cards = await fetchCards({
      where: and(where, inArray(opportunities.id, pageIds))!,
      orderBy: [asc(opportunities.id)],
      now,
      searching: !!search,
      student,
    });
    const position = new Map(pageIds.map((id, i) => [id, i]));
    items = cards.sort((a, b) => position.get(a.id)! - position.get(b.id)!);
  } else if (total) {
    items = await fetchCards({
      where,
      orderBy: [openRank, ...order],
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
      now,
      searching: !!search,
      student,
    });
  }
  const correction = plan?.corrected && total > 0 ? { original: plan.original, corrected: plan.corrected } : null;
  const everything = filtersSql(institutionId, { ...params, situation: "todos" }, now, search);
  const [situationCounts, categoryCounts] = await Promise.all([
    countSituations(everything, now, !!search),
    countCategories(filtersSql(institutionId, { ...params, categories: [] }, now, search), !!search),
  ]);
  const preview =
    params.situation !== "todos" && situationCounts.closed > 0 ? await closedPreview(everything, now, !!search) : [];
  return { items, total, page, pageCount, correction, situationCounts, categoryCounts, closedPreview: preview };
}

// ---------- detalhes ----------

export type TagRef = { slug: string; name: string };

/**
 * Importado pelo admin e ainda sem nenhum membro (D68): a vitrine avisa que veio de comunicado da UNIFEI. Projeto do
 * wizard que perdeu os membros (usuário apagado) não é "comunicado", por isso a marca de importado também conta.
 */
async function isUnclaimed(projectId: string, importedAt: Date | null): Promise<boolean> {
  if (!importedAt) return false;
  const [row] = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(eq(projectMembers.projectId, projectId))
    .limit(1);
  return row === undefined;
}

export async function getPublicOpportunity(institutionId: string, slug: string, now: Date = new Date()) {
  const [row] = await db
    .select({
      opportunity: {
        id: opportunities.id,
        slug: opportunities.slug,
        title: opportunities.title,
        description: opportunities.description,
        roleArea: opportunities.roleArea,
        internalSelectionEnabled: opportunities.internalSelectionEnabled,
        externalUrl: opportunities.externalUrl,
        applyByContact: opportunities.applyByContact,
        customQuestion: opportunities.customQuestion,
        scholarshipType: opportunities.scholarshipType,
        fundingAgency: opportunities.fundingAgency,
        scholarshipValueCents: opportunities.scholarshipValueCents,
        weeklyHours: opportunities.weeklyHours,
        vacanciesCount: opportunities.vacanciesCount,
        targetCourseIds: opportunities.targetCourseIds,
        minSemester: opportunities.minSemester,
        maxSemester: opportunities.maxSemester,
        deadlineAt: opportunities.deadlineAt,
        applicationsOpenOn: opportunities.applicationsOpenOn,
        interviewStartsOn: opportunities.interviewStartsOn,
        interviewEndsOn: opportunities.interviewEndsOn,
        resultOn: opportunities.resultOn,
        activitiesStartOn: opportunities.activitiesStartOn,
        availabilityRequirement: opportunities.availabilityRequirement,
        noOtherScholarship: opportunities.noOtherScholarship,
        status: opportunities.status,
        closedAt: opportunities.closedAt,
        createdAt: opportunities.createdAt,
        updatedAt: opportunities.updatedAt,
      },
      projectId: projects.id,
      projectImportedAt: projects.importedAt,
      project: {
        slug: projects.slug,
        name: projects.name,
        acronym: projects.acronym,
        shortDescription: projects.shortDescription,
        category: projects.category,
        institute: projects.institute,
        advisorName: projects.advisorName,
        websiteUrl: projects.websiteUrl,
        instagramUrl: projects.instagramUrl,
        contactEmail: projects.contactEmail,
        verified: projects.hasInstitutionalBadge,
        status: projects.status,
      },
    })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(and(eq(opportunities.institutionId, institutionId), eq(opportunities.slug, slug), publicOpportunitySql()));
  if (!row) return null;

  const { opportunity } = row;
  const project = { ...row.project, unclaimed: await isUnclaimed(row.projectId, row.projectImportedAt) };
  const courseRows = opportunity.targetCourseIds.length
    ? await db
        .select({ code: courses.code, name: courses.name })
        .from(courses)
        .where(and(eq(courses.institutionId, institutionId), inArray(courses.id, opportunity.targetCourseIds)))
        .orderBy(asc(courses.name))
    : [];

  const tagRows = await db
    .select({ relation: opportunityTags.relationType, slug: tags.normalizedSlug, name: tags.name })
    .from(opportunityTags)
    .innerJoin(tags, eq(tags.id, opportunityTags.tagId))
    .where(eq(opportunityTags.opportunityId, opportunity.id))
    .orderBy(asc(tags.name), asc(tags.id));
  const tagGroups: Record<"THEME" | "DESIRED_SKILL" | "DEVELOPED_SKILL", TagRef[]> = {
    THEME: [],
    DESIRED_SKILL: [],
    DEVELOPED_SKILL: [],
  };
  for (const t of tagRows) tagGroups[t.relation].push({ slug: t.slug, name: t.name });

  const isOpen = isOpportunityOpen(opportunity, project.status, now);
  const closedOn = isOpen ? null : (closedOnDate(opportunity, now) ?? null);
  return { opportunity, project, courses: courseRows, tags: tagGroups, isOpen, closedOn };
}

export async function getPublicProject(institutionId: string, slug: string, now: Date = new Date()) {
  const [project] = await db
    .select({
      id: projects.id,
      slug: projects.slug,
      name: projects.name,
      acronym: projects.acronym,
      shortDescription: projects.shortDescription,
      description: projects.description,
      category: projects.category,
      institute: projects.institute,
      advisorName: projects.advisorName,
      websiteUrl: projects.websiteUrl,
      instagramUrl: projects.instagramUrl,
      contactEmail: projects.contactEmail,
      verified: projects.hasInstitutionalBadge,
      status: projects.status,
      importedAt: projects.importedAt,
    })
    .from(projects)
    .where(
      and(
        eq(projects.institutionId, institutionId),
        eq(projects.slug, slug),
        inArray(projects.status, ["ACTIVE", "ARCHIVED"]),
      ),
    );
  if (!project) return null;

  const where = and(
    eq(opportunities.institutionId, institutionId),
    eq(opportunities.projectId, project.id),
    publicOpportunitySql(),
  )!;
  const all = await fetchCards({
    where,
    orderBy: [asc(opportunities.deadlineAt), asc(opportunities.id)],
    now,
  });
  const open = all.filter((c) => c.isOpen);
  const closed = all
    .filter((c) => !c.isOpen)
    .sort((a, b) => (b.closedOn?.getTime() ?? 0) - (a.closedOn?.getTime() ?? 0));
  // O id fica fora de `project`, que vai para a página; só o botão "Denunciar" o usa.
  const { id: projectId, importedAt, ...publicProject } = project;
  return {
    project: { ...publicProject, unclaimed: await isUnclaimed(projectId, importedAt) },
    projectId,
    open,
    closed,
  };
}

// ---------- filtros ----------

export async function listFilterOptions(
  institutionId: string,
): Promise<{ courses: { code: string; name: string; institute: string }[]; tags: { slug: string; name: string }[] }> {
  const [courseRows, tagRows] = await Promise.all([
    db
      .select({ code: courses.code, name: courses.name, institute: courses.institute })
      .from(courses)
      .where(eq(courses.institutionId, institutionId))
      .orderBy(asc(courses.institute), asc(courses.name)),
    db
      .select({ slug: tags.normalizedSlug, name: tags.name })
      .from(opportunityTags)
      .innerJoin(tags, eq(tags.id, opportunityTags.tagId))
      .innerJoin(opportunities, eq(opportunities.id, opportunityTags.opportunityId))
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .where(
        and(
          eq(opportunities.institutionId, institutionId),
          eq(tags.institutionId, institutionId),
          publicOpportunitySql(),
          openOpportunitySql(new Date()),
        ),
      )
      .groupBy(tags.id, tags.normalizedSlug, tags.name)
      .orderBy(sql`count(*) desc`, asc(tags.name))
      .limit(12),
  ]);
  return { courses: courseRows, tags: tagRows };
}
