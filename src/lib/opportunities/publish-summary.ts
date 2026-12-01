import { applicationRouteLabel, cardScholarshipLabel, coursesLabel } from "@/lib/public/labels";
import type { SummaryItem } from "@/lib/summary";
import { formatDay } from "@/lib/time";
import type { OpportunityInput } from "@/lib/validation/opportunity";

type PublishInput = Pick<
  OpportunityInput,
  | "title"
  | "deadline"
  | "applicationsOpenOn"
  | "externalUrl"
  | "internalSelectionEnabled"
  | "customQuestion"
  | "scholarshipType"
  | "fundingAgency"
  | "scholarshipValueCents"
  | "vacanciesCount"
  | "targetCourseIds"
>;

/** O que vai ficar público ao publicar o processo (D54), com os mesmos rótulos do card e da página. */
export function publishSummary(
  input: PublishInput,
  opts: { courseNames: Record<string, string>; projectName?: string },
): SummaryItem[] {
  const items: SummaryItem[] = [];
  if (opts.projectName) items.push({ label: "Projeto", value: opts.projectName });
  items.push(
    { label: "Título", value: input.title },
    { label: "Inscrições até", value: input.deadline ? formatDay(input.deadline) : "Inscrições contínuas" },
  );
  if (input.applicationsOpenOn) {
    items.push({ label: "Abertura das inscrições", value: formatDay(input.applicationsOpenOn) });
  }
  items.push({
    label: "Como se inscrever",
    value: applicationRouteLabel({
      internalSelectionEnabled: input.internalSelectionEnabled,
      hasExternalUrl: Boolean(input.externalUrl),
    }),
  });
  if (input.externalUrl) items.push({ label: "Link do edital", value: input.externalUrl });
  if (input.customQuestion) items.push({ label: "Pergunta aos candidatos", value: input.customQuestion, long: true });
  items.push(
    { label: "Modalidade", value: cardScholarshipLabel(input) },
    { label: "Vagas", value: input.vacanciesCount === 1 ? "1 vaga" : `${input.vacanciesCount} vagas` },
    {
      label: "Cursos",
      value:
        input.targetCourseIds.length === 0
          ? coursesLabel(0)
          : input.targetCourseIds.map((id) => opts.courseNames[id] ?? id).join(", "),
    },
  );
  return items;
}
