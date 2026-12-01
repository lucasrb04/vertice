/**
 * E-mail de contato que a página pode mostrar (D69). Projeto sem responsável veio de comunicado enviado à comunidade
 * UNIFEI, muitas vezes com e-mail pessoal: só quem entrou com a conta institucional vê. Decidido no servidor, para o
 * endereço nem chegar ao HTML de quem não está logado.
 */
export function contactForViewer(
  project: { contactEmail: string | null; unclaimed: boolean },
  signedIn: boolean,
): string | null {
  return project.unclaimed && !signedIn ? null : project.contactEmail;
}
