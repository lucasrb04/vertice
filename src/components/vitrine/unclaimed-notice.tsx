import { UNCLAIMED_NOTICE } from "@/lib/import/messages";

/** Projeto importado do e-mail institucional, ainda sem ninguém no Vértice (D68). Texto discreto, sem cor de alerta. */
export function UnclaimedNotice({ className }: { className?: string }) {
  return <p className={className ? `text-sm text-ink-2 ${className}` : "text-sm text-ink-2"}>{UNCLAIMED_NOTICE}</p>;
}
