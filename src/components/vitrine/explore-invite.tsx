import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { ClosedPreviewProject } from "@/lib/public/queries";
import { ProjectTile } from "./project-tile";

/**
 * Convite no fim da lista de abertos (D70): muitos projetos recebem voluntários fora do processo seletivo, então quem
 * não achou um aberto é levado a "Explorar todos". Os quadrados são dos projetos que encerraram há menos tempo.
 */
export function ExploreInvite({
  href,
  preview,
  closed,
  closedProjects,
  narrowed,
}: {
  href: string;
  preview: ClosedPreviewProject[];
  closed: number;
  closedProjects: number;
  /** Com busca ou filtro: o texto fala dos processos que combinam, não do total de projetos. */
  narrowed: boolean;
}) {
  const count = narrowed
    ? `${closed} ${closed === 1 ? "processo anterior combina" : "processos anteriores combinam"} com a sua busca: conheça os projetos e fale com a equipe.`
    : `${closedProjects} ${closedProjects === 1 ? "projeto já abriu" : "projetos já abriram"} processo por aqui: conheça o que eles fazem e fale com a equipe.`;
  return (
    <section
      aria-labelledby="explorar-todos"
      className="grid items-center gap-4 rounded-2xl bg-surface p-5 shadow-card sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-6 sm:px-6"
    >
      {preview.length > 0 && (
        <div aria-hidden="true" className="flex pl-1 [&>*+*]:-ml-2.5">
          {preview.map((p) => (
            <span key={`${p.name}-${p.acronym ?? ""}`} className="rounded-[13px] bg-surface p-[3px]">
              <ProjectTile category={p.category} name={p.name} acronym={p.acronym} size="sm" />
            </span>
          ))}
        </div>
      )}
      <div className="min-w-0">
        <h2 id="explorar-todos" className="text-[1.2rem] font-bold text-ink">
          Não encontrou o que procurava?
        </h2>
        <p className="mt-1 max-w-prose text-ink-2">
          Muitos projetos aceitam voluntários fora do período de seleção. {count}
        </p>
      </div>
      <Button asChild className="max-sm:w-full">
        <Link href={href} prefetch={false}>
          Explorar todos os processos
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </section>
  );
}
