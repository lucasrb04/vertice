import Link from "next/link";
import { BrandMark } from "@/components/layout/brand";
import { ContrastToggle } from "@/components/layout/contrast-toggle";
import { Shell } from "@/components/layout/shell";
import type { Contrast } from "@/lib/contrast";

export function SiteFooter({ contrast }: { contrast: Contrast | null }) {
  return (
    <footer className="mt-16 pb-8">
      <Shell>
        <div className="flex flex-col gap-3 border-t border-line pt-6 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2.5">
            <BrandMark className="size-5" />
            Vértice — vagas e projetos da UNIFEI, Campus Itajubá.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link
              href="/privacidade"
              className="font-medium text-ink-2 underline-offset-4 hover:text-ink hover:underline"
            >
              Política de Privacidade
            </Link>
            {/* Último elemento focável da página: Shift+Tab a partir do início chega nele. */}
            <ContrastToggle initial={contrast} />
          </div>
        </div>
      </Shell>
    </footer>
  );
}
