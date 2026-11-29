"use client";

import { Bookmark } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useState, useTransition } from "react";
import type { ActionResult } from "@/actions/result";
import { saveOpportunityAction, unsaveOpportunityAction } from "@/actions/saved.actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const pressed = "aria-pressed:border-line-strong aria-pressed:bg-fact";
const FAILED = "Não foi possível agora. Tente de novo.";

/** Texto da recusa: o "não encontrado" aqui é o processo que encerrou (ou saiu do ar) depois de a página abrir. */
function refusal(result: ActionResult | null): string {
  if (!result || result.ok) return FAILED;
  return result.error === "NOT_FOUND" ? "Este processo não está mais aberto para salvar." : result.message;
}

/**
 * Salvar e remover dos salvos (D66). Botão de alternância com nome fixo: o estado vai em `aria-pressed` e o aviso,
 * na região `status`, que fica sempre no DOM para ser anunciada. Muda na hora e volta atrás se a action recusar.
 * `compact` é o botão só de ícone do card, acima do link esticado do título; a recusa aparece embaixo dele.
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
      setError(refusal(result));
    });
  }

  const icon = <Bookmark aria-hidden className={cn(saved && "fill-current")} />;
  return (
    <div className={cn(compact ? "relative z-10 flex flex-col items-start gap-1" : "space-y-1.5")}>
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
      <p role="status" className={cn("text-sm text-ink-2 empty:sr-only", compact && "sr-only")}>
        {notice}
        {notice === "Processo salvo." && !compact ? " Ele aparece no seu painel." : ""}
      </p>
      {error && (
        <p role="alert" className={cn("text-sm font-semibold text-danger-ink", compact && "max-w-[28ch]")}>
          {error}
        </p>
      )}
    </div>
  );
}

const RemovedContext = createContext<(message: string) => void>(() => {});

/**
 * Lista de salvos do painel: guarda o aviso de remoção numa região `status` fora da lista (o item some junto com o
 * botão) e leva o foco ao título da seção, que precisa de `tabIndex={-1}` e do id `headingId`.
 */
export function SavedListNotice({ headingId, children }: { headingId: string; children: ReactNode }) {
  const [notice, setNotice] = useState("");
  function removed(message: string) {
    setNotice(message);
    document.getElementById(headingId)?.focus();
  }
  return (
    <RemovedContext.Provider value={removed}>
      <p role="status" className="sr-only">
        {notice}
      </p>
      {children}
    </RemovedContext.Provider>
  );
}

/** "Remover" da lista do painel: depois da action, `router.refresh()` tira o item da lista. */
export function RemoveSavedButton({ opportunityId, title }: { opportunityId: string; title: string }) {
  const router = useRouter();
  const removed = useContext(RemovedContext);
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
            if (!result?.ok) {
              setError(result?.message ?? FAILED);
              return;
            }
            removed(`${title} removido dos salvos.`);
            router.refresh();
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
