"use client";

import type { MouseEvent } from "react";

const LINK =
  "sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-[11px] focus:bg-ink focus:px-4 focus:text-[0.95rem] focus:font-bold focus:text-surface";

/**
 * Leva o foco ao destino sem navegar pelo fragmento: a entrada de histórico sem estado que o `#id` criaria é
 * ignorada pelo roteador no Voltar. O tabindex só existe até o próximo blur ou clique; fixo, um clique em
 * qualquer texto focaria o contêiner e o Tab seguinte voltaria ao topo. A tecla de atalho também dispara o clique.
 */
function jumpTo(event: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  // Com um diálogo modal aberto, o resto da página fica aria-hidden e o foco deve continuar no diálogo.
  if (target.closest('[aria-hidden="true"]')) return;
  target.setAttribute("tabindex", "-1");
  target.focus();
  // pointerdown chega antes de o clique escolher o foco: um clique dentro do destino já focado não o mantém.
  const release = () => {
    target.removeAttribute("tabindex");
    target.removeEventListener("blur", release);
    document.removeEventListener("pointerdown", release, true);
  };
  target.addEventListener("blur", release);
  document.addEventListener("pointerdown", release, true);
}

/**
 * Primeiros elementos focáveis da página (eMAG, RNF02). O href fica para quem está sem JavaScript. As teclas de
 * atalho seguem a convenção do eMAG: 1 para o conteúdo, 2 para o menu (D52).
 */
export function SkipLinks() {
  return (
    <>
      {/* biome-ignore lint/a11y/noAccessKey lint/a11y/useValidAnchor: atalhos do eMAG (RNF02, D52); é link de salto, com href sem JS. */}
      <a href="#conteudo" accessKey="1" className={LINK} onClick={(event) => jumpTo(event, "conteudo")}>
        Pular para o conteúdo
      </a>
      {/* biome-ignore lint/a11y/noAccessKey lint/a11y/useValidAnchor: atalhos do eMAG (RNF02, D52); é link de salto, com href sem JS. */}
      <a href="#menu" accessKey="2" className={LINK} onClick={(event) => jumpTo(event, "menu")}>
        Pular para o menu
      </a>
    </>
  );
}
