/** Preferência de alto contraste (RNF02, D53), gravada pelo botão do rodapé e lida pelo RootLayout. */
export type Contrast = "high" | "normal";

export const CONTRAST_COOKIE = "vertice-contrast";

/** Um ano: a escolha vale para as próximas visitas. */
export const CONTRAST_MAX_AGE = 60 * 60 * 24 * 365;

/** Sem escolha válida devolve null, e o CSS segue o `prefers-contrast` do sistema. */
export function parseContrast(value: string | undefined): Contrast | null {
  return value === "high" || value === "normal" ? value : null;
}
