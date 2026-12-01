export const UNCLAIMED_NOTICE =
  "Divulgado a partir de comunicado da UNIFEI. Este projeto ainda não tem responsável no Vértice.";
export const OWNED_PROJECT = "Este projeto já tem responsável no Vértice; peça a ele para publicar o processo.";
export const HIDDEN_PROJECT = "Projeto oculto ou arquivado.";
export const DUPLICATE_IN_DB = "Processo já publicado no Vértice.";
export const PAST_DEADLINE_WARNING = "Prazo encerrado: entra como histórico.";
export const NO_DEADLINE_WARNING = "Sem prazo: inscrições contínuas, fica aberto até ser encerrado.";
export const NO_LINK_WARNING = "Sem link: inscrição pelo contato do projeto.";

export const duplicateInFile = (line: number) => `Repetido no arquivo (linha ${line}).`;
export const projectDiffers = (line: number) => `Dados do projeto diferem da linha ${line}; vale a linha ${line}.`;
