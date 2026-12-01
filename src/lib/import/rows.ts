import type { z } from "zod";
import { makeOpportunitySchema, type OpportunityInput } from "@/lib/validation/opportunity";
import { type ImportedProjectInput, importedProjectSchema } from "@/lib/validation/project";
import { CATEGORY_CODES, IMPORT_COLUMNS, type ImportColumn, SCHOLARSHIP_CODES } from "./columns";
import { NO_LINK_NOR_CONTACT } from "./messages";
import type { RawRow } from "./read-file";

export type RowOrigin = { subject: string | null; date: string | null };

export type ValidRow = {
  line: number;
  projectKey: string;
  titleKey: string;
  origin: RowOrigin;
  project: ImportedProjectInput;
  opportunity: OpportunityInput;
};

export type InvalidRow = { line: number; projectName: string; title: string; origin: RowOrigin; errors: string[] };

export type RowResult = { ok: true; row: ValidRow } | { ok: false; row: InvalidRow };

/** Chave de comparação de nomes de projeto e títulos: minúsculas, sem acento, espaços colapsados. */
export function normalizeKey(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const BR_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** `DD/MM/AAAA` vira `AAAA-MM-DD`; o resto segue como está e o schema decide (inclusive "Data inválida."). */
function toDay(value: string): string {
  const m = value.match(BR_DATE);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : value;
}

const list = (value: string) =>
  value
    .split(";")
    .map((v) => v.trim())
    .filter(Boolean);

const byScopeField = (scope: ImportColumn["scope"], field: string) =>
  IMPORT_COLUMNS.find((c) => c.scope === scope && c.field === field);

function codeList(codes: Record<string, string>): string {
  const keys = Object.keys(codes);
  return `${keys.slice(0, -1).join(", ")} ou ${keys.at(-1)}`;
}

/**
 * Mapeia uma linha do CSV para as entradas do wizard e valida com os mesmos schemas (D68). Erros saem prefixados
 * pela coluna. Valores que nem chegam a ter o tipo certo (código desconhecido, número, SIM/NAO) ganham a mensagem
 * daqui e o erro do schema para o mesmo campo é descartado, para não dizer duas vezes a mesma coisa.
 */
export function validateRow(raw: RawRow, ctx: { today: string; courseIdByCode: Map<string, string> }): RowResult {
  const v = (key: string) => (raw.values[key] ?? "").trim();
  const errors: string[] = [];
  const flagged = { project: new Set<string>(), opportunity: new Set<string>() };
  const flag = (key: string, message: string) => {
    const column = IMPORT_COLUMNS.find((c) => c.key === key)!;
    flagged[column.scope as "project" | "opportunity"].add(column.field!);
    errors.push(`${key}: ${message}`);
  };

  const code = <T extends Record<string, string>>(key: string, codes: T): T[keyof T] | undefined => {
    const value = v(key).toUpperCase();
    if (!value) return undefined;
    if (Object.hasOwn(codes, value)) return codes[value as keyof T];
    flag(key, `Valor inválido. Use ${codeList(codes)}.`);
    return undefined;
  };
  const int = (key: string): number | undefined => {
    const value = v(key);
    if (!value) return undefined;
    if (/^\d+$/.test(value)) return Number(value);
    flag(key, "Número inválido.");
    return undefined;
  };
  const bool = (key: string): boolean => {
    const value = v(key).toUpperCase();
    if (value === "SIM") return true;
    if (value === "" || value === "NAO" || value === "NÃO") return false;
    flag(key, "Use SIM ou NAO.");
    return false;
  };
  const courses = (): string[] => {
    const ids = new Set<string>();
    for (const c of list(v("processo_cursos")).map((c) => c.toUpperCase())) {
      const id = ctx.courseIdByCode.get(c);
      if (id) ids.add(id);
      else flag("processo_cursos", `Curso desconhecido: ${c}.`);
    }
    return [...ids];
  };
  const tags = (key: string) => list(v(key)).map((name) => ({ name }));

  const projectValues: z.input<typeof importedProjectSchema> = {
    name: v("projeto_nome"),
    acronym: v("projeto_sigla"),
    category: code("projeto_categoria", CATEGORY_CODES) as z.input<typeof importedProjectSchema>["category"],
    institute: v("projeto_instituto"),
    advisorName: v("projeto_coordenador"),
    shortDescription: v("projeto_descricao_curta"),
    description: v("projeto_descricao"),
    contactEmail: v("projeto_email_contato"),
    websiteUrl: v("projeto_site"),
    instagramUrl: v("projeto_instagram"),
  };

  // Modo importado (D69): sem link vira inscrição pelo contato, prazo vazio vira contínuo e prazo vencido, histórico.
  const opportunitySchema = makeOpportunitySchema({ today: ctx.today, imported: true });
  const opportunityValues: z.input<typeof opportunitySchema> = {
    title: v("processo_titulo"),
    description: v("processo_descricao"),
    roleArea: v("processo_area"),
    vacanciesCount: int("processo_vagas"),
    deadline: toDay(v("processo_prazo")),
    externalUrl: v("processo_link_edital"),
    internalSelectionEnabled: false,
    scholarshipType: code("processo_bolsa", SCHOLARSHIP_CODES),
    fundingAgency: v("processo_agencia"),
    scholarshipValue: v("processo_valor_bolsa"),
    weeklyHours: int("processo_horas_semanais"),
    applicationsOpenOn: toDay(v("processo_abertura")),
    interviewStartsOn: toDay(v("processo_entrevista_inicio")),
    interviewEndsOn: toDay(v("processo_entrevista_fim")),
    resultOn: toDay(v("processo_resultado")),
    activitiesStartOn: toDay(v("processo_inicio_atividades")),
    targetCourseIds: courses(),
    minSemester: int("processo_periodo_minimo"),
    availabilityRequirement: v("processo_disponibilidade"),
    noOtherScholarship: bool("processo_sem_acumulo_bolsa"),
    tags: {
      THEME: tags("tags_tema"),
      DESIRED_SKILL: tags("tags_habilidades_desejadas"),
      DEVELOPED_SKILL: tags("tags_habilidades_desenvolvidas"),
    },
  };

  // Sem link, a inscrição é pelo e-mail de contato (D69): sem nenhum dos dois, a linha não tem canal.
  if (!v("processo_link_edital") && !v("projeto_email_contato")) {
    flagged.opportunity.add("externalUrl");
    errors.push(NO_LINK_NOR_CONTACT);
  }
  const project = importedProjectSchema.safeParse(projectValues);
  const opportunity = opportunitySchema.safeParse(opportunityValues);
  const collect = (scope: "project" | "opportunity", issues: z.core.$ZodIssue[]) => {
    for (const issue of issues) {
      const path = issue.path.map(String);
      const column = byScopeField(scope, path.slice(0, 2).join(".")) ?? byScopeField(scope, path[0] ?? "");
      if (column && flagged[scope].has(column.field!)) continue;
      const message = column ? `${column.key}: ${issue.message}` : issue.message;
      if (!errors.includes(message)) errors.push(message);
    }
  };
  if (!project.success) collect("project", project.error.issues);
  if (!opportunity.success) collect("opportunity", opportunity.error.issues);

  const origin = { subject: v("origem_assunto") || null, date: v("origem_data") || null };
  if (errors.length > 0 || !project.success || !opportunity.success) {
    return {
      ok: false,
      row: { line: raw.line, projectName: v("projeto_nome"), title: v("processo_titulo"), origin, errors },
    };
  }
  return {
    ok: true,
    row: {
      line: raw.line,
      projectKey: normalizeKey(project.data.name),
      titleKey: normalizeKey(opportunity.data.title),
      origin,
      project: project.data,
      opportunity: opportunity.data,
    },
  };
}
