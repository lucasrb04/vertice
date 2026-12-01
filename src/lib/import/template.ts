import { CATEGORY_HINTS, IMPORT_COLUMNS } from "./columns";

function csvField(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Modelo baixado no admin e versionado em `docs/importacao/modelo-importacao.csv`. */
export function buildTemplateCsv(): string {
  const header = IMPORT_COLUMNS.map((c) => c.key).join(",");
  const example = IMPORT_COLUMNS.map((c) => csvField(c.example)).join(",");
  return `${header}\n${example}\n`;
}

const INTRO = `# Instruções para gerar a planilha de importação do Vértice

Você vai receber e-mails institucionais da UNIFEI (Campus Itajubá) que divulgam processos seletivos: PET,
iniciação científica, extensão, equipes de competição, empresas juniores, laboratórios e afins. Transforme-os em
**um arquivo CSV** no formato abaixo. O arquivo será importado no Vértice, a plataforma de processos seletivos da
UNIFEI, e cada linha vira um processo publicado.

## Regras principais

1. **Uma linha = um processo seletivo.** Um e-mail pode render várias linhas (vários projetos ou várias seleções
   distintas) ou nenhuma.
2. **Nunca invente dados.** Se o e-mail não traz uma informação, deixe a célula vazia. Isso vale para e-mail de
   contato, prazo, link, valores e datas. Uma linha com campo obrigatório vazio volta como erro, e quem importa
   decide o que fazer. Não complete por dedução nem por conhecimento externo.
3. **E-mail de contato:** use só um e-mail que aparece na mensagem como contato do projeto ou do processo. Os
   remetentes genéricos (\`divulgacao@unifei.edu.br\`, \`sistemas@mail.unifei.edu.br\`) **não** servem como contato
   do projeto. Se a mensagem traz o e-mail do projeto e o e-mail pessoal de alguém, prefira o do projeto. Se a
   mensagem não traz nenhum e-mail de contato, deixe a célula vazia: a linha entra se tiver link (regra 4).
4. **Link do edital:** precisa começar com \`https://\`. Se o e-mail traz o link sem protocolo (ex.:
   \`www.lna.br/l/pci\`), escreva-o com \`https://\` na frente. Encurtadores (ex.: \`https://bit.ly/...\`) são aceitos.
   Link \`http://\` não é aceito. Inscrição pelo Instagram ("link na bio"): use o link do perfil (ex.:
   \`https://instagram.com/equipe\`). **Sem link** (inscrição por e-mail, WhatsApp, QR code), deixe a célula
   vazia e escreva em \`processo_descricao\` como se inscrever: o processo aparece como "inscrição pelo contato do
   projeto". Nas descrições, **nunca copie e-mail nem telefone** de pessoas (ex.: escreva "envie mensagem para o
   contato do projeto"): o contato fica protegido, a descrição não. O que sobrar, a importação troca por "o contato do
   projeto". Linha sem link e sem e-mail de contato volta
   como erro, porque não há como se inscrever.
5. **Quem pode se candidatar:** inclua só oportunidades a que **alunos da UNIFEI** podem se candidatar. Chamada de
   outra instituição aberta a alunos entra com \`projeto_categoria = OUTRO\`. Vagas só para graduados, profissionais,
   servidores ou pós-graduandos ficam de fora.
6. **O que não é processo seletivo fica de fora:** resultados, convocações, listas de aprovados, eventos, palestras,
   cursos e avisos sem inscrição.
7. **Prazo:** inclua também os processos com prazo já vencido; eles entram como histórico do projeto. Se o
   processo não tem prazo (fluxo contínuo), deixe \`processo_prazo\` **vazio**: nunca escreva palavras como
   "indeterminado" no lugar da data. Vazio vira "inscrições contínuas", a não ser que o comunicado tenha mais de
   90 dias: aí o processo entra encerrado. Por isso, preencha sempre \`origem_data\` com a data do e-mail.
8. **Mesmo edital em vários e-mails** (divulgação, prorrogação, retificação): gere **uma linha só**, com a
   informação mais recente (ex.: o prazo prorrogado).
9. **Mesmo projeto em linhas diferentes:** escreva \`projeto_nome\` exatamente igual em todas elas.
10. **Textos:** as descrições aceitam Markdown simples (negrito, itálico, listas e links \`https://\`). HTML não é
    aceito. Copie o conteúdo relevante do e-mail com fidelidade; reorganizar em lista é permitido, acrescentar
    informação não é.
11. **Datas:** use \`DD/MM/AAAA\`. Se o e-mail traz dia e mês sem o ano, use o ano que deixa a data como a próxima
    ocorrência depois da data do e-mail; se continuar ambíguo, deixe vazio.
12. **Tags:** classifique o processo com poucos termos curtos tirados do próprio conteúdo (ex.: \`Ensino\`,
    \`Robótica\`, \`Python\`). No máximo 10 por coluna.
13. **Tamanhos:** respeite os limites da tabela de colunas. Em \`projeto_instituto\`, só a sigla; em
    \`processo_area\`, uma área curta. Listas longas vão para a descrição.

## Formato do arquivo

- CSV em **UTF-8**, separador **vírgula** (não ponto e vírgula).
- A primeira linha é o cabeçalho, com exatamente os nomes de coluna abaixo.
- Campo que contém vírgula, aspas ou quebra de linha vai entre aspas duplas; aspas dentro dele são escritas
  duplicadas (\`""\`).
- Listas dentro de uma célula usam \`;\` (ex.: \`FIS;MAT\`).
- Booleanos: \`SIM\` ou \`NAO\`.
- No máximo 200 linhas de processos por arquivo e 1 MB.

## Colunas

Colunas marcadas com **\\*** são obrigatórias.
`;

const COURSES_INTRO = `## Cursos (\`processo_cursos\`)

Use só estes códigos. Quando o edital restringe a uma habilitação que não está na lista (ex.: "só licenciatura"),
use o código do curso e explique a restrição em \`processo_descricao\`.
`;

const EXAMPLE = `## Exemplo

E-mail:

> Informamos que foi publicado o Edital PET nº 593/2026 – PRG, referente ao processo seletivo de alunos para o PET
> Formação de Professores em Ciências Exatas. 03 vagas para bolsistas e 04 vagas para não bolsistas. Para alunos dos
> cursos de Licenciatura em Física ou Licenciatura em Matemática. Inscrições: de 14/12/2026 a 11/03/2027. Tutor:
> Professor Adhimar Flávio Oliveira. O edital e os anexos estão disponíveis no link https://bit.ly/PETUnifei

Linha gerada (veja o arquivo \`modelo-importacao.csv\`). Atenção: esse e-mail **não traz e-mail de contato**. O modelo
usa \`contato-ficticio@unifei.edu.br\` só para ilustrar o formato; na vida real essa célula ficaria **vazia** e a
linha voltaria como erro na importação.

Devolva apenas o conteúdo do CSV, com exatamente o cabeçalho do modelo.
`;

/**
 * Texto para colar no chat da IA que monta o CSV. Versionado em `docs/importacao/instrucoes-ia.md`; os cursos vêm
 * da instituição (no admin, do banco), então a lista acompanha o que a importação aceita.
 */
export function buildAiInstructions(courses: ReadonlyArray<{ code: string; name: string }>): string {
  const columns = IMPORT_COLUMNS.map((c) => `| \`${c.key}\`${c.required ? "\\*" : ""} | ${c.hint} | ${c.format} |`);
  const categories = Object.entries(CATEGORY_HINTS).map(([code, hint]) => `| \`${code}\` | ${hint} |`);
  const courseRows = courses.map((c) => `| \`${c.code}\` | ${c.name} |`);
  return [
    INTRO,
    "| Coluna | Conteúdo | Formato e limite |",
    "|---|---|---|",
    ...columns,
    "",
    "## Categorias (`projeto_categoria`)",
    "",
    "| Código | Significado |",
    "|---|---|",
    ...categories,
    "",
    COURSES_INTRO,
    "| Código | Curso |",
    "|---|---|",
    ...courseRows,
    "",
    EXAMPLE,
  ].join("\n");
}
