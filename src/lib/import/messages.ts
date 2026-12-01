export const UNCLAIMED_NOTICE =
  "Divulgado a partir de comunicado da UNIFEI. Este projeto ainda não tem responsável no Vértice.";
export const OWNED_PROJECT = "Este projeto já tem responsável no Vértice; peça a ele para publicar o processo.";
export const HIDDEN_PROJECT = "Projeto oculto ou arquivado.";
export const DUPLICATE_IN_DB = "Processo já publicado no Vértice.";
export const EXTERNAL_URL_REQUIRED = "processo_link_edital: Informe o link do edital (https).";

export const duplicateInFile = (line: number) => `Repetido no arquivo (linha ${line}).`;
export const projectDiffers = (line: number) => `Dados do projeto diferem da linha ${line}; vale a linha ${line}.`;
