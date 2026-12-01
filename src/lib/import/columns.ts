/**
 * Contrato da importação (D68): fonte única das colunas do CSV. Dela saem o modelo, as instruções para a IA e o
 * mapeamento de cada linha para a entrada dos schemas do wizard.
 */
export { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS } from "./read-file";

export type ImportColumn = {
  key: string;
  required: boolean;
  scope: "project" | "opportunity" | "origin";
  /** Campo da entrada do schema (`tags.THEME` para as tags); nulo nas colunas de origem. */
  field: string | null;
  /** O que a coluna traz, como as instruções para a IA explicam. */
  hint: string;
  format: string;
  /** Valor da linha de exemplo do modelo. */
  example: string;
};

export const CATEGORY_CODES = {
  IC: "SCIENTIFIC_INIT",
  EXTENSAO: "EXTENSION",
  PROJETO_ESPECIAL: "SPECIAL_PROJECT",
  PET: "PET",
  EMPRESA_JUNIOR: "JUNIOR_ENTERPRISE",
  LABORATORIO: "LAB_GROUP",
  OUTRO: "OTHER",
} as const;

export const CATEGORY_HINTS: Record<keyof typeof CATEGORY_CODES, string> = {
  IC: "Iniciação científica (PIBIC, PIVIC, FAPEMIG, CNPq)",
  EXTENSAO: "Projeto de extensão",
  PROJETO_ESPECIAL: "Equipe de competição ou projeto especial (Baja, Fórmula, Aerodesign…)",
  PET: "Programa de Educação Tutorial",
  EMPRESA_JUNIOR: "Empresa júnior",
  LABORATORIO: "Laboratório ou grupo de pesquisa ou estudo",
  OUTRO: "Qualquer outro caso, inclusive chamadas externas abertas a alunos",
};

export const SCHOLARSHIP_CODES = { VOLUNTARIO: "VOLUNTARY", BOLSA: "PAID", AMBOS: "BOTH" } as const;

const DATE = "`DD/MM/AAAA`";

const col = (
  key: string,
  scope: ImportColumn["scope"],
  field: string | null,
  hint: string,
  format: string,
  opts: { required?: boolean; example?: string } = {},
): ImportColumn => ({ key, scope, field, hint, format, required: opts.required ?? false, example: opts.example ?? "" });

const req = (example: string) => ({ required: true, example });

export const IMPORT_COLUMNS: readonly ImportColumn[] = [
  col(
    "projeto_nome",
    "project",
    "name",
    "Nome do projeto, programa, grupo ou equipe",
    "3 a 140 caracteres",
    req("PET Formação de Professores em Ciências Exatas"),
  ),
  col("projeto_sigla", "project", "acronym", "Sigla do projeto, se houver", "até 20"),
  col(
    "projeto_categoria",
    "project",
    "category",
    "Categoria do projeto",
    'um código da tabela "Categorias"',
    req("PET"),
  ),
  col(
    "projeto_instituto",
    "project",
    "institute",
    "Sigla do instituto ou órgão da UNIFEI (ex.: `IESTI`, `IMC`, `PRG`), nunca o nome por extenso",
    "até 32",
  ),
  col(
    "projeto_coordenador",
    "project",
    "advisorName",
    "Professor coordenador, tutor ou orientador, como aparece no e-mail",
    "até 120",
    { example: "Adhimar Flávio Oliveira" },
  ),
  col(
    "projeto_descricao_curta",
    "project",
    "shortDescription",
    "Uma ou duas frases resumindo o projeto, com base no e-mail",
    "até 280",
    req("Programa de Educação Tutorial voltado à formação de professores de Física e Matemática."),
  ),
  col("projeto_descricao", "project", "description", "Descrição mais longa do projeto", "Markdown, até 5000"),
  col(
    "projeto_email_contato",
    "project",
    "contactEmail",
    "E-mail de contato que aparece na mensagem; vazio se não houver (veja a regra 3)",
    "e-mail válido",
    { example: "contato-ficticio@unifei.edu.br" },
  ),
  col("projeto_site", "project", "websiteUrl", "Site do projeto", "`https://`, até 255"),
  col("projeto_instagram", "project", "instagramUrl", "Instagram do projeto", "`https://`, até 255"),
  col(
    "processo_titulo",
    "opportunity",
    "title",
    'Título do processo (ex.: "Seleção de bolsistas — Edital nº 12/2026")',
    "5 a 160",
    req("Seleção de alunos — Edital PET nº 593/2026"),
  ),
  col(
    "processo_descricao",
    "opportunity",
    "description",
    "O que o processo oferece e pede: atividades, vagas, público, requisitos",
    "Markdown, até 5000",
    req(
      "Processo seletivo de alunos para o PET Formação de Professores em Ciências Exatas.\n\n" +
        "- 3 vagas para bolsistas e 4 vagas para não bolsistas\n" +
        "- Para alunos dos cursos de Licenciatura em Física ou Licenciatura em Matemática",
    ),
  ),
  col(
    "processo_area",
    "opportunity",
    "roleArea",
    'Área ou subsistema da vaga, curto (ex.: "Telemetria"); lista de várias áreas vai na descrição',
    "até 80",
  ),
  col("processo_vagas", "opportunity", "vacanciesCount", "Número total de vagas", "inteiro de 1 a 99; vazio = 1", {
    example: "7",
  }),
  col(
    "processo_prazo",
    "opportunity",
    "deadline",
    "Último dia das inscrições; vazio = inscrições contínuas (veja a regra 7)",
    DATE,
    { example: "11/03/2027" },
  ),
  col(
    "processo_link_edital",
    "opportunity",
    "externalUrl",
    "Link do edital ou da página de inscrição; vazio = inscrição pelo contato do projeto (veja a regra 4)",
    "`https://`, até 500",
    { example: "https://bit.ly/PETUnifei" },
  ),
  col(
    "processo_bolsa",
    "opportunity",
    "scholarshipType",
    "Tipo de vaga",
    "`VOLUNTARIO`, `BOLSA` ou `AMBOS`; vazio = `VOLUNTARIO`",
    { example: "AMBOS" },
  ),
  col(
    "processo_agencia",
    "opportunity",
    "fundingAgency",
    "Agência ou programa de fomento (ex.: `CNPq`, `FAPEMIG`, `PIBIC`)",
    "até 64",
  ),
  col("processo_valor_bolsa", "opportunity", "scholarshipValue", "Valor mensal da bolsa em reais", "ex.: `700,00`"),
  col("processo_horas_semanais", "opportunity", "weeklyHours", "Carga horária semanal", "inteiro de 4 a 20"),
  col("processo_abertura", "opportunity", "applicationsOpenOn", "Primeiro dia das inscrições", DATE, {
    example: "14/12/2026",
  }),
  col("processo_entrevista_inicio", "opportunity", "interviewStartsOn", "Início das entrevistas ou dinâmicas", DATE),
  col(
    "processo_entrevista_fim",
    "opportunity",
    "interviewEndsOn",
    "Fim das entrevistas ou dinâmicas (exige o início)",
    DATE,
  ),
  col("processo_resultado", "opportunity", "resultOn", "Data do resultado", `${DATE}, não antes do prazo`),
  col(
    "processo_inicio_atividades",
    "opportunity",
    "activitiesStartOn",
    "Início das atividades",
    `${DATE}, não antes do prazo`,
  ),
  col(
    "processo_cursos",
    "opportunity",
    "targetCourseIds",
    "Cursos que podem se candidatar",
    'códigos da tabela "Cursos" separados por `;`; vazio = todos',
    { example: "FIS;MAT" },
  ),
  col("processo_periodo_minimo", "opportunity", "minSemester", "Período mínimo do curso", "inteiro de 1 a 12"),
  col(
    "processo_disponibilidade",
    "opportunity",
    "availabilityRequirement",
    "Disponibilidade de horário exigida",
    "até 200",
  ),
  col(
    "processo_sem_acumulo_bolsa",
    "opportunity",
    "noOtherScholarship",
    "O edital proíbe acumular com outra bolsa?",
    "`SIM` ou `NAO`; vazio = `NAO`",
  ),
  col("tags_tema", "opportunity", "tags.THEME", "Temas centrais", "nomes separados por `;`, até 10", {
    example: "Ensino;Formação de professores",
  }),
  col(
    "tags_habilidades_desejadas",
    "opportunity",
    "tags.DESIRED_SKILL",
    "Habilidades desejáveis",
    "nomes separados por `;`, até 10",
  ),
  col(
    "tags_habilidades_desenvolvidas",
    "opportunity",
    "tags.DEVELOPED_SKILL",
    "O que o aluno vai aprender",
    "nomes separados por `;`, até 10",
  ),
  col("origem_assunto", "origin", null, "Assunto do e-mail de origem", "texto (não é publicado)", {
    example: "Edital PET nº 593/2026 – PRG",
  }),
  col("origem_data", "origin", null, "Data do e-mail de origem", `${DATE} (não é publicado)`, {
    example: "24/11/2026",
  }),
];

export const IMPORT_COLUMN_KEYS = IMPORT_COLUMNS.map((c) => c.key);
export const REQUIRED_COLUMN_KEYS = IMPORT_COLUMNS.filter((c) => c.required).map((c) => c.key);
