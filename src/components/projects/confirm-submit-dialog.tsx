"use client";

import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { SummaryItem } from "@/lib/applications/apply-summary";

/**
 * Confirmação antes de gravar uma candidatura ou publicar um processo (RNF02, D54), com o resumo do que vai ser
 * enviado. Abre com o foco em "Voltar" (dois Enter não enviam, como na D48) e fica "Enviando…" até a navegação;
 * quem chama fecha o diálogo quando o servidor recusa. Ao fechar, o foco volta ao botão que abriu.
 */
export function ConfirmSubmitDialog({
  open,
  title,
  description,
  items,
  note,
  confirmLabel,
  pending,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  items: SummaryItem[];
  note?: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // Sem AlertDialogTrigger, o Radix devolveria o foco ao <body>: guardamos quem tinha o foco ao abrir.
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <AlertDialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-lg"
        onOpenAutoFocus={() => {
          returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="font-heading text-[1.2rem] font-bold text-ink">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-ink-2">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="grid gap-3 rounded-xl bg-surface-2 p-4">
          {items.map((item) => (
            <div key={item.label} className="grid gap-0.5">
              <dt className="text-sm font-semibold [overflow-wrap:anywhere] text-ink-2">{item.label}</dt>
              <dd
                className={
                  item.long
                    ? "max-h-40 overflow-y-auto whitespace-pre-line [overflow-wrap:anywhere] text-ink"
                    : "[overflow-wrap:anywhere] text-ink"
                }
              >
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
        {note && <p className="text-sm font-medium text-ink">{note}</p>}
        <AlertDialogFooter className="rounded-b-2xl border-line bg-surface">
          <AlertDialogCancel disabled={pending}>Voltar</AlertDialogCancel>
          <Button type="button" disabled={pending} onClick={onConfirm}>
            {pending ? "Enviando…" : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
