import { CATEGORY_LABELS, type ProjectCategory, type ScholarshipType } from "@/lib/projects/labels";
import type { ProficiencyLevel } from "@/lib/validation/profile";

/**
 * Motor de compatibilidade (ARCHITECTURE §5, D7–D13, D59): função pura, determinística e sem I/O. Regras
 * explícitas, sem IA. Tags se comparam pelo id (aliases já apontam para a tag canônica).
 */

export type MatchTag = { id: string; name: string };

export type MatchStudent = {
  courseId: string | null;
  preferredCategories: ProjectCategory[];
  prefersPaidScholarship: boolean;
  interests: MatchTag[];
  knownSkills: Array<MatchTag & { level: ProficiencyLevel }>;
  wantToLearn: MatchTag[];
};

export type MatchOpportunity = {
  category: ProjectCategory;
  scholarshipType: ScholarshipType;
  targetCourseIds: string[];
  themes: MatchTag[];
  desiredSkills: MatchTag[];
  developedSkills: MatchTag[];
};

export type MatchTier = "HIGH" | "MEDIUM" | "LOW";

export interface MatchResult {
  score: number;
  tier: MatchTier;
  reasons: { type: "POSITIVE" | "WARNING"; text: string }[];
}

export const MAX_REASONS = 3;

const W_THEME = 0.35;
const W_SKILLS = 0.45;
const W_LEARN = 0.25;
const W_TECH = 0.2;
const W_CONTEXT = 0.2;
const RESTRICTED_COURSE = 0.45;
const VOLUNTARY_FOR_PAID = 0.25;
const OTHER_CATEGORY = 0.5;
const RHO: Record<ProficiencyLevel, number> = { 1: 0.7, 2: 0.9, 3: 1.0 };

export function matchTier(score: number): MatchTier {
  if (score >= 80) return "HIGH";
  if (score >= 50) return "MEDIUM";
  return "LOW";
}

/** Sem nenhuma tag o score sairia só de categoria e bolsa e não diria nada: sem selo (D59). */
export function hasMatchProfile(student: MatchStudent): boolean {
  return student.interests.length + student.knownSkills.length + student.wantToLearn.length > 0;
}

const ids = (tags: MatchTag[]) => new Set(tags.map((t) => t.id));

/** Tags de `tags` cujo id está em `set`, sem repetir, em ordem alfabética (pt-BR). */
function common(tags: MatchTag[], set: Set<string>): string[] {
  const names = new Map(tags.filter((t) => set.has(t.id)).map((t) => [t.id, t.name]));
  return [...names.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** "X"; "X e Y"; "X, Y e mais N". */
function names(list: string[]): string {
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} e ${list[1]}`;
  return `${list[0]}, ${list[1]} e mais ${list.length - 2}`;
}

export function calculateOpportunityMatch(student: MatchStudent, opportunity: MatchOpportunity): MatchResult {
  const mine = ids([...student.interests, ...student.knownSkills, ...student.wantToLearn]);
  const themes = ids(opportunity.themes);
  const developed = ids(opportunity.developedSkills);
  const desired = ids(opportunity.desiredSkills);

  // S_tema: cobertura dos temas da vaga suavizada por Jaccard.
  const themeHits = [...themes].filter((id) => mine.has(id)).length;
  const union = new Set([...mine, ...themes]).size;
  const sTheme = 0.7 * (themeHits / Math.max(themes.size, 1)) + 0.3 * (themeHits / Math.max(union, 1));

  // S_hab: aprender (25%) + técnico (20%); sem DESIRED_SKILL, os 45% vão para aprender.
  const learnHits = common(opportunity.developedSkills, ids(student.wantToLearn));
  const sLearn = learnHits.length / Math.max(developed.size, 1);
  const knownLevel = new Map(student.knownSkills.map((k) => [k.id, k.level]));
  let techSum = 0;
  for (const id of desired) {
    const level = knownLevel.get(id);
    if (level) techSum += RHO[level];
  }
  const sTech = techSum / Math.max(desired.size, 1);
  const sSkills = desired.size === 0 ? sLearn : (W_LEARN * sLearn + W_TECH * sTech) / W_SKILLS;

  // S_ctx: categoria (50%) e bolsa (50%).
  const preferredCategory = student.preferredCategories.includes(opportunity.category);
  const voluntaryForPaid = student.prefersPaidScholarship && opportunity.scholarshipType === "VOLUNTARY";
  const sContext = 0.5 * (preferredCategory ? 1 : OTHER_CATEGORY) + 0.5 * (voluntaryForPaid ? VOLUNTARY_FOR_PAID : 1);

  // Φ: vaga restrita e curso fora da lista. Sem curso informado não dá para afirmar a restrição.
  const restricted = opportunity.targetCourseIds.length > 0;
  const ineligible = restricted && student.courseId !== null && !opportunity.targetCourseIds.includes(student.courseId);
  const phi = ineligible ? RESTRICTED_COURSE : 1;

  const raw = phi * (W_THEME * sTheme + W_SKILLS * sSkills + W_CONTEXT * sContext);
  // Corta o ruído do ponto flutuante antes do round(): 0.28 + 0.14 + 0.075 dá 49.4999… em vez de 49.5.
  const score = Math.min(100, Math.max(0, Math.round(Number((raw * 100).toFixed(6)))));

  const warnings: string[] = [];
  if (ineligible) warnings.push("Voltado a outros cursos; confira no edital se o seu é aceito.");
  if (restricted && student.courseId === null) {
    warnings.push("Aberto só a alguns cursos. Informe o seu no perfil para conferir.");
  }
  if (voluntaryForPaid) warnings.push("Vaga voluntária (você prefere bolsa remunerada).");

  const positives: string[] = [];
  if (learnHits.length > 0) positives.push(`Desenvolve ${names(learnHits)}, que você quer aprender.`);
  const techHits = common(opportunity.desiredSkills, new Set(knownLevel.keys()));
  if (techHits.length > 0) positives.push(`Pede ${names(techHits)}, que você já sabe.`);
  const themeNames = common(opportunity.themes, mine);
  if (themeNames.length > 0) positives.push(`Combina com o que você marcou: ${names(themeNames)}.`);
  if (student.prefersPaidScholarship && opportunity.scholarshipType !== "VOLUNTARY") {
    positives.push("Tem bolsa remunerada, como você prefere.");
  }
  if (preferredCategory) {
    positives.push(`É de ${CATEGORY_LABELS[opportunity.category]}, um tipo de projeto que você procura.`);
  }

  const reasons = [
    ...warnings.map((text) => ({ type: "WARNING" as const, text })),
    ...positives.map((text) => ({ type: "POSITIVE" as const, text })),
  ].slice(0, MAX_REASONS);

  return { score, tier: matchTier(score), reasons };
}
