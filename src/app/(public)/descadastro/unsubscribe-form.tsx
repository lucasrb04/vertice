"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ActionResult } from "@/actions/result";
import { unsubscribeAction } from "@/actions/unsubscribe.actions";
import { Button } from "@/components/ui/button";

const profileLink = "font-semibold text-ink underline underline-offset-4 hover:decoration-2";

export function UnsubscribeForm({ token }: { token: string }) {
  const [state, submit, pending] = useActionState<ActionResult<null> | null>(() => unsubscribeAction(token), null);

  if (state?.ok) {
    return (
      <div role="status" className="mt-6">
        <p className="text-[1.05rem] text-ink">Pronto: você não vai mais receber alertas de processos novos.</p>
        <p className="mt-2 text-ink-2">
          Mudou de ideia? Religue em{" "}
          <Link href="/perfil" className={profileLink}>
            Meu perfil
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <form action={submit} className="mt-6">
      {state && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-danger-ink/25 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
        >
          {state.fieldErrors?.token?.[0] ?? state.message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Desligando…" : "Desligar alertas"}
      </Button>
    </form>
  );
}
