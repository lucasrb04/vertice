import { z } from "zod";
import { normalizeTagSlug } from "@/lib/search/tags";
import { optionalHttpsUrl } from "./common";
import { type TagRef, tagRefSchema } from "./opportunity";
import { PROJECT_CATEGORIES } from "./project";

export const PROFILE_TAGS_MAX = 10;
export const PROFILE_LINK_MAX = 255;
export const PROFICIENCY_LEVELS = [1, 2, 3] as const;
export type ProficiencyLevel = (typeof PROFICIENCY_LEVELS)[number];
export const PROFICIENCY_LABELS: Record<ProficiencyLevel, string> = {
  1: "Básico",
  2: "Intermediário",
  3: "Avançado",
};

export const REPEATED_TAG = "Tag repetida.";
const TOO_MANY_TAGS = `No máximo ${PROFILE_TAGS_MAX} tags.`;

/** Chave de comparação dentro de uma lista: o id, ou o slug do nome de uma tag nova. */
const refKey = (ref: TagRef) => ("id" in ref ? `id:${ref.id}` : `name:${normalizeTagSlug(ref.name)}`);
const hasRepeated = (refs: TagRef[]) => new Set(refs.map(refKey)).size !== refs.length;

const tagList = z
  .array(tagRefSchema)
  .max(PROFILE_TAGS_MAX, TOO_MANY_TAGS)
  .refine((refs) => !hasRepeated(refs), REPEATED_TAG)
  .default([]);

const knownSkill = z.object({
  tag: tagRefSchema,
  level: z.union(PROFICIENCY_LEVELS.map((n) => z.literal(n)), { error: "Escolha o nível." }),
});

/**
 * Perfil do estudante (RF12, D58). Tudo é opcional: perfil parcial é válido, e a candidatura continua
 * exigindo curso e período no próprio formulário. Alertas só com opção explícita (D56).
 */
export const profileSchema = z.object({
  courseId: z
    .union([z.literal(""), z.uuid({ error: "Escolha o seu curso." })], { error: "Escolha o seu curso." })
    .nullish()
    .transform((v) => (v ? v : null)),
  currentSemester: z
    .number({ error: "Informe um período de 1 a 12." })
    .int()
    .min(1, "Informe um período de 1 a 12.")
    .max(12, "Informe um período de 1 a 12.")
    .nullish()
    .transform((v) => v ?? null),
  preferredCategories: z
    .array(z.enum(PROJECT_CATEGORIES))
    .default([])
    .transform((list) => [...new Set(list)]),
  prefersPaidScholarship: z.boolean().default(false),
  interests: tagList,
  knownSkills: z
    .array(knownSkill)
    .max(PROFILE_TAGS_MAX, TOO_MANY_TAGS)
    .refine((items) => !hasRepeated(items.map((i) => i.tag)), REPEATED_TAG)
    .default([]),
  wantToLearn: tagList,
  emailAlertsEnabled: z.boolean().default(false),
  githubUrl: optionalHttpsUrl(PROFILE_LINK_MAX),
  linkedinUrl: optionalHttpsUrl(PROFILE_LINK_MAX),
  lattesUrl: optionalHttpsUrl(PROFILE_LINK_MAX),
  portfolioUrl: optionalHttpsUrl(PROFILE_LINK_MAX),
});

export type ProfileInput = z.input<typeof profileSchema>;
export type ProfileData = z.output<typeof profileSchema>;
