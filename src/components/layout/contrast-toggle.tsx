"use client";

import { Contrast as ContrastIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { CONTRAST_COOKIE, CONTRAST_MAX_AGE, type Contrast } from "@/lib/contrast";

const PREFERS_MORE = "(prefers-contrast: more)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(PREFERS_MORE);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * Liga e desliga o alto contraste (RNF02, D53). Sem escolha salva, o estado é o do sistema (`prefers-contrast`).
 * A troca é imediata no `<html>`, e o cookie faz o servidor já renderizar no modo nas próximas páginas.
 */
export function ContrastToggle({ initial }: { initial: Contrast | null }) {
  const [choice, setChoice] = useState(initial);
  // No servidor a mídia é desconhecida: sem cookie e com o sistema pedindo mais contraste, a página já chega no modo
  // (pelo CSS) e só o aria-pressed passa a true depois da hidratação.
  const systemPrefersMore = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PREFERS_MORE).matches,
    () => false,
  );
  const pressed = choice ? choice === "high" : systemPrefersMore;

  function toggle() {
    // Desligar com o sistema pedindo mais contraste grava "normal", que vence a mídia no CSS.
    const next: Contrast = pressed ? "normal" : "high";
    document.documentElement.dataset.contrast = next;
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    // biome-ignore lint/suspicious/noDocumentCookie: preferência visual sem dado pessoal; a Cookie Store API ainda não cobre os navegadores suportados.
    document.cookie = `${CONTRAST_COOKIE}=${next}; path=/; max-age=${CONTRAST_MAX_AGE}; samesite=lax${secure}`;
    setChoice(next);
  }

  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={toggle}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 font-semibold text-ink hover:border-line-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
    >
      <ContrastIcon aria-hidden className="size-[18px]" />
      Alto contraste
    </button>
  );
}
