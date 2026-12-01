export const UNCLAIMED_NOTICE =
  "Divulgado a partir de comunicado da UNIFEI. Este projeto ainda não tem responsável no Vértice.";
export const OWNED_PROJECT = "Este projeto já tem responsável no Vértice; peça a ele para publicar o processo.";
export const HIDDEN_PROJECT = "Projeto oculto ou arquivado.";
export const DUPLICATE_IN_DB = "Processo já publicado no Vértice.";
export const PAST_DEADLINE_WARNING = "Prazo encerrado: entra como histórico.";
export const NO_DEADLINE_WARNING = "Sem prazo: inscrições contínuas, fica aberto até ser encerrado.";
/** Sem prazo e comunicado mais velho que isso: não é fluxo contínuo de verdade, o e-mail só não trazia a data. */
export const STALE_ROLLING_DAYS = 90;
export const staleRollingWarning = (date: string) =>
  `Sem prazo e comunicado de ${date}, há mais de ${STALE_ROLLING_DAYS} dias: entra encerrado.`;
export const NO_LINK_WARNING = "Sem link: inscrição pelo contato do projeto.";
export const NO_LINK_NOR_CONTACT =
  "processo_link_edital: Sem link e sem e-mail de contato, não há como se inscrever. Inscrição pelo Instagram: use o link do perfil.";
export const CONTACT_IN_TEXT_WARNING =
  "Descrição com e-mail ou telefone: esse texto fica público; só o campo de contato é protegido.";

export const duplicateInFile = (line: number) => `Repetido no arquivo (linha ${line}).`;
export const projectDiffers = (line: number) => `Dados do projeto diferem da linha ${line}; vale a linha ${line}.`;
