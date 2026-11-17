import { projectInitials } from "@/lib/projects/initials";
import type { ProjectCategory } from "@/lib/projects/labels";
import { cn } from "@/lib/utils";

/**
 * Cor de cada categoria: é o que faz os cards deixarem de parecer iguais (spec "Cor por categoria"). Os valores
 * ficam no globals.css, que troca a paleta no alto contraste (D53).
 */
export const CATEGORY_COLORS: Record<ProjectCategory, { bg: string; ink: string }> = {
  SCIENTIFIC_INIT: { bg: "var(--cat-sci-bg)", ink: "var(--cat-sci-ink)" },
  EXTENSION: { bg: "var(--cat-ext-bg)", ink: "var(--cat-ext-ink)" },
  SPECIAL_PROJECT: { bg: "var(--cat-special-bg)", ink: "var(--cat-special-ink)" },
  PET: { bg: "var(--cat-pet-bg)", ink: "var(--cat-pet-ink)" },
  JUNIOR_ENTERPRISE: { bg: "var(--cat-junior-bg)", ink: "var(--cat-junior-ink)" },
  LAB_GROUP: { bg: "var(--cat-lab-bg)", ink: "var(--cat-lab-ink)" },
  OTHER: { bg: "var(--cat-other-bg)", ink: "var(--cat-other-ink)" },
};

const SIZES = {
  sm: "size-10 rounded-[10px] text-[0.7rem]",
  md: "size-12 rounded-xl text-[0.8rem] sm:size-[60px] sm:rounded-[14px] sm:text-base",
  lg: "size-16 rounded-2xl text-base sm:size-[72px] sm:text-lg",
} as const;

/** Quadrado do projeto: sigla (ou iniciais) na cor da categoria. Decorativo; o nome sempre aparece ao lado. */
export function ProjectTile({
  category,
  name,
  acronym,
  size = "md",
  className,
}: {
  category: ProjectCategory;
  name: string;
  acronym: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const label = projectInitials(name, acronym);
  const { bg, ink } = CATEGORY_COLORS[category];
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: bg, color: ink }}
      className={cn(
        // Contorno por sombra interna, que não rouba espaço da sigla: transparente no modo normal, na cor da sigla
        // no alto contraste, em que o quadrado fica sem fundo.
        "grid shrink-0 place-items-center overflow-hidden px-1 text-center shadow-[inset_0_0_0_2px_var(--tile-edge)] font-heading leading-none font-extrabold tracking-[-0.01em] break-all",
        SIZES[size],
        // Siglas compridas (até 20 caracteres) encolhem para caber no quadrado.
        label.length > 4 && "text-[0.62rem] sm:text-[0.7rem]",
        className,
      )}
    >
      {label.length > 8 ? label.slice(0, 8) : label}
    </span>
  );
}
