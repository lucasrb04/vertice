import type { ImportReport, ImportRowStatus } from "@/lib/import/service";

const STATUS: Record<ImportRowStatus, { label: string; className: string }> = {
  NEW_PROJECT: { label: "Novo projeto", className: "bg-money-soft text-money-ink" },
  EXISTING_PROJECT: { label: "Projeto existente sem dono", className: "bg-money-soft text-money-ink" },
  DUPLICATE: { label: "Duplicado", className: "bg-fact text-ink" },
  ERROR: { label: "Erro", className: "bg-danger-soft text-danger-ink" },
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function summaryText({ summary }: ImportReport): string {
  return [
    `${plural(summary.ready, "processo pronto", "processos prontos")} em ${plural(summary.projects, "projeto", "projetos")}, ${plural(summary.newProjects, "novo", "novos")}`,
    plural(summary.duplicates, "duplicado", "duplicados"),
    plural(summary.errors, "com erro", "com erro"),
  ].join(" · ");
}

/** Prévia linha a linha (spec §3.3). A tabela rola sozinha no celular, sem rolar a página de lado. */
export function ImportReportTable({ report }: { report: ImportReport }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface shadow-card">
      <table className="w-full min-w-[720px] text-left text-sm">
        <caption className="sr-only">Prévia da importação, uma linha por processo do arquivo</caption>
        <thead className="border-b border-line text-ink-2">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              Linha
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Processo
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Prazo
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Origem
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Situação
            </th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((row) => (
            <tr key={row.line} className="border-b border-line-soft align-top last:border-0">
              <td className="px-4 py-3 tabular-nums text-ink-2">{row.line}</td>
              <td className="px-4 py-3 [overflow-wrap:anywhere]">
                <span className="font-semibold text-ink">{row.title || "(sem título)"}</span>
                <span className="block text-ink-2">{row.projectName || "(sem projeto)"}</span>
              </td>
              <td className="px-4 py-3 tabular-nums whitespace-nowrap text-ink">
                {row.deadline ? row.deadline.split("-").reverse().join("/") : row.status === "ERROR" ? "—" : "Contínuo"}
              </td>
              <td className="px-4 py-3 text-ink-2 [overflow-wrap:anywhere]">
                {row.origin.subject ?? "—"}
                {row.origin.date && <span className="block tabular-nums">{row.origin.date}</span>}
              </td>
              <td className="px-4 py-3">
                <span
                  className={`inline-block rounded-[8px] px-2 py-0.5 font-semibold ${STATUS[row.status].className}`}
                >
                  {STATUS[row.status].label}
                </span>
                {row.messages.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-ink-2">
                    {row.messages.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
