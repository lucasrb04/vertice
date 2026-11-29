"use client";

import { Bookmark } from "lucide-react";
import { useState, useTransition } from "react";
import { saveOpportunityAction, unsaveOpportunityAction } from "@/actions/saved.actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const pressed = "aria-pressed:border-line-strong aria-pressed:bg-fact";

/**
 * Salvar e remover dos salvos (D66). Botão de alternância com nome fixo: o estado vai em `aria-pressed` e o aviso,
 * na região `status`. Muda na hora e volta atrás se a action recusar. `compact` é o botão só de ícone do card, que
 * fica acima do link esticado do título.
 */
export function SaveButton({
  opportunityId,
  title,
  initialSaved,
  compact = false,
}: {
  opportunityId: string;
  title: string;
  initialSaved: boolean;
  compact?: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function toggle() {
    if (pending) return;
    const next = !saved;
    setSaved(next);
    setError("");
    startTransition(async () => {
      const action = next ? saveOpportunityAction : unsaveOpportunityAction;
      const result = await action({ opportunityId }).catch(() => null);
      if (result?.ok) {
        setNotice(next ? "Processo salvo." : "Processo removido dos salvos.");
        return;
      }
      setSaved(!next);
      setNotice("");
      setError(result?.message ?? "Não foi possível salvar agora. Tente de novo.");
    });
  }

  const icon = <Bookmark aria-hidden className={cn(saved && "fill-current")} />;
  return (
    <div className={cn(compact ? "relative z-10" : "space-y-1.5")}>
      {compact ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`Salvar ${title}`}
          aria-pressed={saved}
          onClick={toggle}
          className={pressed}
        >
          {icon}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-pressed={saved}
          onClick={toggle}
          className={cn("w-full", pressed)}
        >
          {icon}
          Salvar processo
        </Button>
      )}
      <p role="status" className={cn(compact ? "sr-only" : "text-sm text-ink-2 empty:hidden")}>
        {notice}
        {notice === "Processo salvo." && !compact ? " Ele aparece no seu painel." : ""}
      </p>
      {error && (
        <p role="alert" className={cn("text-sm font-semibold text-danger-ink", compact && "sr-only")}>
          {error}
        </p>
      )}
    </div>
  );
}

/** "Remover" da lista do painel; a action revalida o `/painel`, e o item sai da lista. */
export function RemoveSavedButton({ opportunityId, title }: { opportunityId: string; title: string }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Remover ${title} dos salvos`}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await unsaveOpportunityAction({ opportunityId }).catch(() => null);
            setError(result?.ok ? "" : (result?.message ?? "Não foi possível remover agora. Tente de novo."));
          })
        }
      >
        {pending ? "Removendo…" : "Remover"}
      </Button>
      {error && (
        <span role="alert" className="text-sm font-semibold text-danger-ink">
          {error}
        </span>
      )}
    </span>
  );
}
