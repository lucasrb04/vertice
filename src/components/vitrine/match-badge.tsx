import { Check, Target, TriangleAlert } from "lucide-react";
import type { MatchResult, MatchTier } from "@/lib/matching/engine";
import { cn } from "@/lib/utils";

const TIER_CLASS: Record<MatchTier, string> = {
  HIGH: "bg-money-soft text-money-ink",
  MEDIUM: "bg-fact text-ink",
  LOW: "bg-fact text-ink-2",
};

/** Selo "NN% compatível" (D60): verde de sucesso na faixa alta, neutro nas outras. */
export function MatchBadge({ match, className }: { match: MatchResult; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.94rem] font-bold tabular-nums",
        TIER_CLASS[match.tier],
        className,
      )}
    >
      <Target aria-hidden className="size-4 shrink-0" />
      {match.score}% compatível
    </span>
  );
}

/** Até três motivos do motor, avisos primeiro (D59). */
export function MatchReasons({ reasons, className }: { reasons: MatchResult["reasons"]; className?: string }) {
  if (reasons.length === 0) return null;
  return (
    <ul aria-label="Detalhes da compatibilidade" className={cn("space-y-1 text-[0.94rem]", className)}>
      {reasons.map((r) => (
        <li key={r.text} className="flex items-start gap-1.5">
          {r.type === "WARNING" ? (
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-urgent-ink" />
          ) : (
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-money-ink" />
          )}
          <span className={cn("[overflow-wrap:anywhere]", r.type === "WARNING" ? "text-urgent-ink" : "text-ink-2")}>
            {r.type === "WARNING" && <span className="sr-only">Atenção: </span>}
            {r.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
