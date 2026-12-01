# Importação de processos divulgados por e-mail (admin)

**Data:** 2026-12-01 · **Fora do roadmap** (pedido do autor) · **Decisão:** D68

## 1. Intenção

Os processos seletivos da UNIFEI (PET, IC, extensão, equipes, laboratórios) circulam pelo e-mail acadêmico
(`divulgacao@unifei.edu.br` e encaminhamentos), sem padrão nenhum de texto. O autor quer **popular o Vértice com
o que já circula ali**, para o site não começar vazio e o aluno encontrar num lugar só o que hoje está espalhado
na caixa de entrada.

O fluxo do autor, fora do Vértice: filtra os e-mails da UNIFEI, entrega-os a uma IA (chat) junto com o
**contrato** que o Vértice fornece, e a IA devolve uma planilha. Dentro do Vértice, o único insumo desta
funcionalidade é **esse arquivo**: o admin entra com a conta `SYSTEM_ADMIN`, sobe o arquivo, revê e publica.

Os processos importados ficam **publicados e sem dono** (nenhuma linha em `project_members`). A reivindicação do
projeto pelo coordenador, com moderação, é uma etapa **posterior**, fora desta spec; aqui só deixamos o projeto
marcado como importado para ela o encontrar.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**

- O Vértice fornece um contrato (modelo CSV + instruções para a IA) que define as colunas e os valores aceitos.
- Uma tela em `/admin/importar` recebe o arquivo, mostra uma prévia linha a linha (válida, duplicada, erro com o
  motivo) e publica as válidas depois de uma confirmação.
- Projetos e processos importados aparecem na vitrine como qualquer outro, com um aviso de que não têm
  responsável no Vértice.

**Não objetivos (desta etapa)**

- Ler e-mail, falar com IA ou extrair dados do texto: tudo isso acontece fora do Vértice.
- Reivindicação do projeto, transferência de dono, fila de moderação de reivindicações.
- Editar no Vértice um projeto/processo importado (ninguém tem papel nele; só a moderação do admin age sobre ele).
- XLSX, Google Sheets ou outros formatos: só CSV.

**Anti-objetivos (seria falha mesmo funcionando)**

- **Inventar dado.** Nada é preenchido por suposição, nem pela IA (o contrato proíbe) nem pelo importador (não há
  default "criativo" para campo obrigatório). Faltou obrigatório → a linha é recusada com o motivo.
- **Publicar no projeto de outra pessoa.** Se o projeto já tem dono no Vértice, a linha é recusada.
- **Duplicar** processos ao importar o mesmo arquivo duas vezes ou arquivos que se sobrepõem.
- Abrir um caminho de escrita fora do `SYSTEM_ADMIN` ou que fure a validação Zod do resto do site.

## 3. Decisões (D68)

### 3.1 Modelo de dados

- `projects` ganha `imported_at timestamptz` (nulo = criado pelo wizard) e `imported_by_user_id uuid` (FK
  `users`, `on delete set null`). É o marcador que a reivindicação futura vai usar. Migration nova.
- "Sem dono" = projeto **sem nenhuma linha** em `project_members`. Nenhum guard muda: `authorizeProjectRole` já
  nega a todos, então ninguém edita, vê candidatos ou abre o painel desses projetos; o admin segue podendo ocultar
  e restaurar pela moderação (D46) e ler em `/admin/conteudo/...` (D50).
- Processo importado: `internalSelectionEnabled = false` sempre (sem dono, ninguém opera o Kanban) e `externalUrl`
  obrigatório (https, como D34). O `CHECK opportunities_has_channel` continua satisfeito.

### 3.2 O contrato

Uma **fonte única** em código (ex.: `src/lib/import/columns.ts`) descreve cada coluna: nome, obrigatória ou não,
formato, valores aceitos, exemplo e uma frase para a IA. Dela saem o modelo CSV, o texto de instruções e o
parser/validador, para os três nunca divergirem.

**Formato do arquivo:** CSV RFC 4180, UTF-8 (BOM aceito e ignorado), separador vírgula, aspas duplas para campos
com vírgula/quebra de linha, primeira linha = cabeçalho com os nomes exatos das colunas (ordem livre; coluna
desconhecida → erro de arquivo; coluna obrigatória ausente → erro de arquivo). **Uma linha = um processo
seletivo**; as colunas do projeto se repetem em cada linha. Limites: **1 MB** e **200 linhas** de dados.

**Colunas** (\* = obrigatória). Listas usam `;` como separador. Booleanos: `SIM`/`NAO`. Datas: `DD/MM/AAAA`
(também aceita `AAAA-MM-DD`).

| Coluna | Campo | Observação |
|---|---|---|
| `projeto_nome`\* | `projects.name` | 3–140. Chave de agrupamento (§3.4). |
| `projeto_sigla` | `acronym` | ≤ 20 |
| `projeto_categoria`\* | `category` | `IC`, `EXTENSAO`, `PROJETO_ESPECIAL`, `PET`, `EMPRESA_JUNIOR`, `LABORATORIO`, `OUTRO` |
| `projeto_instituto` | `institute` | ≤ 32 (ex.: `IESTI`) |
| `projeto_coordenador` | `advisorName` | ≤ 120; nome como aparece no e-mail |
| `projeto_descricao_curta`\* | `shortDescription` | ≤ 280; a IA resume o que o e-mail diz do projeto |
| `projeto_descricao` | `description` | Markdown restrito (D21), ≤ 5000 |
| `projeto_email_contato`\* | `contactEmail` | Um e-mail que **aparece na mensagem** como contato do projeto ou do processo |
| `projeto_site` | `websiteUrl` | https |
| `projeto_instagram` | `instagramUrl` | https |
| `processo_titulo`\* | `title` | 5–160 |
| `processo_descricao`\* | `description` | Markdown restrito, ≤ 5000; trecho relevante do e-mail |
| `processo_area` | `roleArea` | ≤ 80 |
| `processo_vagas` | `vacanciesCount` | 1–99; padrão 1 |
| `processo_prazo`\* | `deadline` | Encerramento das inscrições; não pode ser anterior a hoje |
| `processo_link_edital`\* | `externalUrl` | **https** obrigatório; encurtador (ex.: bit.ly) é aceito |
| `processo_bolsa` | `scholarshipType` | `VOLUNTARIO` (padrão), `BOLSA`, `AMBOS` |
| `processo_agencia` | `fundingAgency` | ≤ 64 (ex.: `CNPq`) |
| `processo_valor_bolsa` | `scholarshipValue` | Formato aceito por `parseBrlToCents` (ex.: `700,00`) |
| `processo_horas_semanais` | `weeklyHours` | 4–20 |
| `processo_abertura` | `applicationsOpenOn` | Data |
| `processo_entrevista_inicio` / `processo_entrevista_fim` | `interviewStartsOn` / `interviewEndsOn` | Datas |
| `processo_resultado` | `resultOn` | Data |
| `processo_inicio_atividades` | `activitiesStartOn` | Data |
| `processo_cursos` | `targetCourseIds` | Códigos de `courses.code` (ex.: `CCO;ECO`); vazio = todos; código desconhecido = erro |
| `processo_periodo_minimo` | `minSemester` | 1–12 |
| `processo_disponibilidade` | `availabilityRequirement` | ≤ 200 |
| `processo_sem_acumulo_bolsa` | `noOtherScholarship` | `SIM`/`NAO`; padrão `NAO` |
| `tags_tema` / `tags_habilidades_desejadas` / `tags_habilidades_desenvolvidas` | tags `THEME` / `DESIRED_SKILL` / `DEVELOPED_SKILL` | Nomes, ≤ 10 por grupo; nomes novos são criados como no formulário |
| `origem_assunto` | — | Assunto do e-mail de origem (rastreio) |
| `origem_data` | — | Data do e-mail de origem (rastreio) |

As colunas `origem_*` não vão para a vitrine: aparecem na prévia (para o admin conferir com a caixa de entrada)
e entram no `metadata` do log de auditoria.

**Validação:** cada linha é mapeada para a entrada de `projectInputSchema` + `makeOpportunitySchema({ today })` e
passa **pelos mesmos schemas** do wizard, com o mesmo "hoje" em São Paulo. Mensagens de erro são as do schema,
prefixadas pela coluna (ex.: "processo_prazo: O prazo não pode ser anterior a hoje."). Regras próprias da
importação, além dos schemas: link do edital obrigatório; seleção pela plataforma sempre desligada; códigos de
curso resolvidos para ids da instituição do admin.

**Instruções para a IA** (texto gerado da fonte única), cobrindo no mínimo:

- uma linha por processo seletivo; um e-mail pode render várias linhas ou nenhuma;
- **nunca inventar**: se o e-mail não traz um dado obrigatório, deixar a célula vazia (a linha vai voltar como erro
  e o autor decide); não completar e-mail de contato, prazo ou link por dedução;
- `projeto_email_contato` só com e-mail que aparece na mensagem; o remetente genérico de divulgação
  (`divulgacao@unifei.edu.br`) não serve como contato do projeto;
- link sem protocolo no e-mail (ex.: `www.lna.br/l/pci`) pode ser escrito com `https://` na frente;
- só incluir oportunidades a que alunos da UNIFEI podem se candidatar; chamada de outra instituição que se encaixe
  vai com `projeto_categoria = OUTRO`; vagas só para graduados/profissionais ficam de fora;
- resultados, convocações, eventos e avisos sem inscrição ficam de fora, assim como processos com prazo vencido;
- o mesmo edital em vários e-mails (divulgação, prorrogação, retificação) vira uma linha só, com a informação mais
  recente;
- usar sempre o mesmo `projeto_nome` para o mesmo projeto em linhas diferentes;
- tabela das categorias, tipos de bolsa e **lista dos códigos de curso** da instituição (lida do banco ao gerar o
  texto);
- devolver CSV UTF-8 com exatamente o cabeçalho do modelo.

### 3.3 Tela `/admin/importar`

- Acesso: `requireSystemAdminPage("/admin/importar")` (não-admin → 404 + auditoria, D24). Link "Importar processos"
  no `/admin`. Página com `robots: noindex`, como as demais do admin.
- **Contrato:** botões "Baixar modelo (CSV)" (cabeçalho + uma linha de exemplo, o PET da §6) e "Baixar instruções
  para a IA" (`.md`), mais um "Copiar instruções".
- **Envio:** campo de arquivo (`.csv`) e botão "Conferir arquivo". Uma Server Action recebe o arquivo, valida e
  devolve a **prévia** sem gravar nada.
- **Prévia:** resumo no topo ("N processos prontos em M projetos, K novos · X duplicados · Y com erro") e uma
  tabela com: nº da linha no arquivo, projeto, título, prazo, origem (assunto/data) e situação:
  - **Novo projeto** / **Projeto existente sem dono** — vai ser publicado;
  - **Duplicado** — já existe, será ignorado (diz qual: processo já publicado ou repetido no arquivo);
  - **Erro** — lista os motivos; não será publicado.
  Linhas com erro não bloqueiam as válidas. Erro de arquivo (cabeçalho, tamanho, encoding) mostra só a mensagem.
- **Publicar:** botão "Publicar N processos" abre o diálogo de confirmação do padrão D54 (resumo do que vai ficar
  público: processos, projetos novos, aviso de que os projetos ficam sem dono e de que não há desfazer em lote;
  ocultar segue pela moderação). Confirmar reenvia **o mesmo arquivo**, e o servidor **revalida tudo** antes de
  gravar (nada da prévia é confiado do cliente). O resultado lista o que foi publicado com links para
  `/processo/[slug]`, e o que foi ignorado/recusado nessa revalidação.
- Visual segue `docs/DESIGN_SYSTEM.md` (D51): `<Shell>`, tokens semânticos, selos de situação com cor + texto (não
  só cor), tabela rolável no celular sem rolagem horizontal da página.

### 3.4 Agrupamento, duplicatas e conflitos

- **Chave do projeto:** `projeto_nome` normalizado (minúsculas, sem acento, espaços colapsados) dentro da
  instituição do admin.
- No arquivo: linhas com a mesma chave formam **um** projeto. Os campos do projeto vêm da **primeira** linha do
  grupo; se outra linha do grupo traz valor diferente num campo de projeto, a prévia mostra um aviso nessa linha
  ("dados do projeto diferem da linha N; vale a linha N"), sem recusar.
- No banco, para cada grupo (`projects.name` não é único, então a chave pode achar vários projetos):
  - **algum** dos projetos com a chave tem membros → recusa (regra "com membros" abaixo), mesmo que haja outro sem
    dono; havendo vários sem dono e `ACTIVE`, anexa ao **mais antigo** *(decisão do Claude: protege o anti-objetivo
    de publicar no projeto de outra pessoa)*;
  - não existe projeto com a chave → **cria** (com `imported_at`/`imported_by_user_id`, slug via
    `nextFreeProjectSlug` como no wizard);
  - existe, **sem membros** e `ACTIVE` → **anexa** os processos a ele (não altera os dados do projeto existente);
  - existe **com membros** → todas as linhas do grupo são **recusadas**: "Este projeto já tem responsável no
    Vértice; peça a ele para publicar o processo.";
  - existe sem membros mas `SUSPENDED`, `UNDER_REVIEW` ou `ARCHIVED` → recusadas: "Projeto oculto ou arquivado."
- **Processo duplicado:** dentro do mesmo projeto, um processo existente (qualquer status) com **o mesmo título
  normalizado, o mesmo `externalUrl` e o mesmo dia de prazo** → ignorado como duplicado. Dentro do arquivo, a
  segunda ocorrência do mesmo projeto + trio é ignorada. *(Decisão do Claude: com "link OU título", várias vagas do
  mesmo edital, que compartilham o link, seriam descartadas, e um link fixo como `bit.ly/PETUnifei` bloquearia o
  edital do semestre seguinte. Reimportar o mesmo arquivo continua dando zero, porque o trio se repete.)*
- A comparação com o banco usa `unaccent`/`lower` no SQL (extensões já instaladas) ou a mesma normalização em
  memória; o builder escolhe, desde que prévia e publicação usem a mesma função.

### 3.5 Gravação

- Uma transação para a publicação inteira. Reaproveita o caminho do wizard: `insertOpportunity` (cursos, tags,
  documento de busca) e o mesmo padrão de slug/savepoint de `createProjectWithOpportunity`, **sem** inserir em
  `project_members`, **sem** o limite de 3 projetos/dia (D22) e **sem** Turnstile (D23): o ator é o
  `SYSTEM_ADMIN` e o volume já é limitado pelas 200 linhas. Também **sem** o limite de 30 tags novas por hora
  (`tagCreationLimiter` em `resolveTagRefs`): uma importação real o estouraria nas primeiras linhas e derrubaria a
  transação inteira, e o limitador em memória é consumido mesmo quando a transação desfaz *(decisão do Claude;
  o teto efetivo é 200 linhas × 30 tags)*. O wizard mantém o limite. Essas funções hoje recebem `user` para
  `institutionId`/autor das tags; o builder adapta a assinatura sem mudar o comportamento do wizard.
- Concorrência: `pg_advisory_xact_lock` por instituição (ex.: `import:<institutionId>`) para duas importações
  simultâneas não criarem o mesmo projeto em dobro.
- Depois do commit: `scheduleVocabularyRebuild(institutionId)`, como no wizard.
- **Auditoria** (`audit_logs`): uma linha `PROCESSES_IMPORTED` (alvo `PROJECT`, `targetId` nulo) com nome do
  arquivo, contagens e, por linha publicada, `origem_assunto`/`origem_data` + ids criados; e uma linha
  `PROJECT_IMPORTED` por projeto criado.
- Os alertas por e-mail (D62–D65), se ligados, tratam os processos importados como qualquer outro: são processos
  reais e públicos.

### 3.6 Vitrine

- Página `/projeto/[slug]` e página `/processo/[slug]` de projeto **sem membros** mostram um aviso discreto (texto,
  sem cor de alerta): "Divulgado a partir de comunicado da UNIFEI. Este projeto ainda não tem responsável no
  Vértice." O link do edital continua sendo o canal de inscrição. Card da lista inicial não muda.
- Denúncia (D46) funciona igual; a regra "membro não denuncia o próprio projeto" simplesmente não se aplica.

## 4. Critérios de aceitação

a) O admin baixa o modelo e as instruções; o modelo tem todas as colunas da fonte única e passa na própria
   validação.
b) Subir um CSV com linhas válidas, duplicadas e com erro mostra a prévia correta sem gravar nada.
c) Publicar cria projetos sem membros, com `imported_at`, e processos sem seleção pela plataforma; eles aparecem na
   página inicial e nas páginas públicas com o aviso de "sem responsável".
d) Reimportar o mesmo arquivo publica zero processos (todos duplicados).
e) Linha de projeto que já tem dono é recusada; nada é gravado nesse projeto.
f) Não-admin recebe 404 na página e `UNAUTHORIZED`/`FORBIDDEN` nas actions; nada é gravado.

## 5. Testes que provam (TDD)

- **Unidade:** parser CSV (aspas, vírgula e quebra de linha dentro de campo, BOM, linhas vazias no fim, cabeçalho
  fora de ordem, coluna desconhecida/ausente, > 200 linhas, > 1 MB); mapeamento linha → entrada dos schemas
  (datas nos dois formatos, `SIM`/`NAO`, listas com `;`, categorias e bolsa em português); normalização da chave
  do projeto; o modelo gerado tem exatamente as colunas da fonte única e o texto de instruções cita todas elas.
- **Integração (Postgres de teste):** prévia não grava; publicação cria projeto sem membros com `imported_at`,
  processo com `externalUrl` e `internalSelectionEnabled = false`, tags, cursos e documento de busca; agrupa
  linhas do mesmo projeto; anexa a projeto existente sem dono; recusa projeto com dono e projeto oculto/arquivado;
  ignora duplicados (banco e arquivo); prazo vencido e link http recusados; código de curso desconhecido recusado;
  revalidação na publicação (estado mudou entre prévia e publicar); duas publicações concorrentes do mesmo arquivo
  não duplicam; auditoria gravada; guards: só `SYSTEM_ADMIN`.
- **E2E (`importar.spec.ts`):** admin abre `/admin/importar`, sobe um CSV de fixture, vê a prévia com as três
  situações, confirma e encontra o processo na página inicial e o aviso na página do projeto; não-admin recebe 404.
  Adicionar `/admin/importar` (com prévia aberta) ao `e2e/acessibilidade-axe.spec.ts` (D55).

## 6. Exemplo (linha do modelo)

Do e-mail "Edital PET nº 593/2026 – PRG" (sem e-mail de contato do projeto na mensagem, então a linha de exemplo
do modelo usa um contato fictício marcado como tal, e as instruções explicam que na vida real essa linha voltaria
como erro):

- `projeto_nome`: PET Formação de Professores em Ciências Exatas · `projeto_categoria`: PET ·
  `projeto_coordenador`: Adhimar Flávio Oliveira · `projeto_descricao_curta`: Programa de Educação Tutorial
  voltado à formação de professores de Física e Matemática.
- `processo_titulo`: Seleção de alunos — Edital PET nº 593/2026 · `processo_vagas`: 7 · `processo_bolsa`: AMBOS ·
  `processo_abertura`: 14/12/2026 · `processo_prazo`: 11/03/2027 · `processo_link_edital`: https://bit.ly/PETUnifei
  · `processo_cursos`: FIS;MAT (o seed tem `FIS` Física e `MAT` Matemática, sem separar licenciatura; a restrição
  "só licenciatura" vai na descrição do processo).

## 7. Deixado para o builder

- Parser CSV próprio (sem dependência nova; o autor atualiza dependências só no fim) ou outra solução, desde que
  coberto pelos testes de unidade.
- Organização de arquivos (`src/lib/import/*`, `src/actions/import.actions.ts`, componentes em
  `src/components/admin/`), nomes de funções e tipos.
- Como o cliente guarda o arquivo entre prévia e publicação (manter o `File` no estado do formulário é suficiente).
- Layout exato da prévia e textos secundários, dentro do design system.
- Atualizar `docs/DECISIONS.md` com a D68 e `docs/ARCHITECTURE.md` com as colunas novas de `projects`.
