import type { SummaryItem } from "@/lib/summary";

/** O que a equipe do projeto vai ver da candidatura, na ordem do formulário (D54). */
export function applySummary(input: {
  opportunityTitle: string;
  courseName: string;
  semester: number;
  profileLink: string | null;
  question: string | null;
  answer: string | null;
}): SummaryItem[] {
  const items: SummaryItem[] = [
    { label: "Processo", value: input.opportunityTitle },
    { label: "Curso", value: input.courseName },
    { label: "Período", value: `${input.semester}º período` },
    { label: "Link de perfil", value: input.profileLink ?? "Não informado" },
  ];
  if (input.question) items.push({ label: input.question, value: input.answer ?? "", long: true });
  return items;
}
