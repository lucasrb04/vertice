const LINK =
  "sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-[11px] focus:bg-ink focus:px-4 focus:text-[0.95rem] focus:font-bold focus:text-surface";

/**
 * Primeiros elementos focáveis da página (eMAG, RNF02). <a> simples, sem next/link: é navegação na própria
 * página. As teclas de atalho seguem a convenção do eMAG: 1 para o conteúdo, 2 para o menu (D52).
 */
export function SkipLinks() {
  return (
    <>
      {/* biome-ignore lint/a11y/noAccessKey: atalhos do eMAG exigidos pelo RNF02 (D52); só dígitos, sem letras. */}
      <a href="#conteudo" accessKey="1" className={LINK}>
        Pular para o conteúdo
      </a>
      {/* biome-ignore lint/a11y/noAccessKey: atalhos do eMAG exigidos pelo RNF02 (D52); só dígitos, sem letras. */}
      <a href="#menu" accessKey="2" className={LINK}>
        Pular para o menu
      </a>
    </>
  );
}
