# Importação: inscrição pelo contato, inscrições contínuas, histórico e contato com login (D69)

Ajustes na importação de processos (D68) a partir do primeiro arquivo real (`docs/importacao/vertice-importacao-2026-12-01.csv`, 42 linhas, só 2 válidas). Decisões do autor em 2026-12-01.

## 1. Por quê

Os comunicados da UNIFEI trazem casos que o contrato recusava:

- **Sem link de inscrição.** A inscrição é pelo e-mail de contato, Instagram, WhatsApp ou QR code.
- **Sem prazo.** As empresas juniores e alguns grupos recrutam em fluxo contínuo. A IA escrevia `indeterminado` porque a coluna era obrigatória.
- **Prazo vencido.** São e-mails de fevereiro a outubro de 2026. O objetivo é popular os projetos, e o histórico serve de referência (D36).
- **Contatos pessoais.** Há e-mails de matrícula e contas pessoais de alunos. Eles foram divulgados à comunidade UNIFEI; publicá-los na web aberta muda o contexto (LGPD, Art. 6º, I e II, e Art. 7º, §7º).

## 2. O que muda

### 2.1 Terceiro canal: inscrição pelo contato do projeto

- **Banco:** nova coluna `opportunities.apply_by_contact boolean not null default false`. O `CHECK opportunities_has_channel` passa a exigir link, seleção pela plataforma **ou** contato.
- **Quando liga:** a importação liga o canal quando a linha não tem link. O wizard não expõe o canal; para ele, a regra continua link ou plataforma (D34).
- **Página do processo**, processo aberto sem link e sem plataforma: em vez de "Acessar edital", aparece o bloco "Inscrição pelo contato do projeto", com o e-mail (respeitando a §2.4) e a frase "As instruções estão na descrição."
- **Card:** o rodapé mostra "Pelo contato do projeto" com ícone de e-mail. Esse texto aparece quando não há link nem plataforma.

### 2.2 Inscrições contínuas: prazo vazio

- **Banco:** `opportunities.deadline_at` passa a aceitar nulo. Isso altera a D35, mas **só a importação** grava nulo; o wizard continua exigindo o prazo.
- **Aberto:** é o processo `OPEN`, de projeto `ACTIVE`, com prazo nulo ou futuro. Ele não encerra sozinho. Encerra quando o projeto for reivindicado e o dono encerrar, ou quando a moderação ocultar.
- **Textos:** o selo vira "Inscrições contínuas". A linha de prazo vira "Inscrições contínuas, sem prazo final". O cronograma omite "Fim das inscrições". `closedOn` de um contínuo é `closedAt` ou nulo.
- **Ordenação por prazo:** os contínuos abertos vêm **depois** dos abertos com prazo e **antes** dos encerrados. Vale para a vitrine, a página do projeto, os salvos e o painel do projeto.
- **Validações cruzadas:** com prazo nulo, as comparações entre o prazo e as datas de abertura, resultado e início das atividades deixam de valer.
- **No arquivo:** prazo vazio significa contínuo. Um texto como `indeterminado` continua "Data inválida.": a IA deve deixar a célula vazia.

### 2.2.1 Sem prazo, mas comunicado antigo (adendo do teste com o arquivo real)

Prazo vazio de comunicado com mais de 90 dias (`origem_data`) não é fluxo contínuo de verdade: o e-mail só não trazia a data. O processo entra **encerrado** (`status = CLOSED`, `closedAt` = dia do comunicado) e a prévia avisa: "Sem prazo e comunicado de dd/mm/aaaa, há mais de 90 dias: entra encerrado." Sem `origem_data` válida, segue contínuo. No arquivo real de 185 linhas, isso derrubou de 17 para 3 os processos abertos.

### 2.2.2 E-mail de contato opcional na importação (adendo)

O comunicado nem sempre traz e-mail. Na importação, `projeto_email_contato` vazio é aceito quando há link; sem link e sem e-mail, a linha é recusada ("não há como se inscrever"). `projects.contact_email` passa a aceitar nulo, e a página não mostra contato quando não há. O projeto novo pega o primeiro e-mail que aparecer entre as linhas do grupo. O wizard segue exigindo o e-mail.

### 2.2.3 Contatos nas descrições (adendo)

A descrição é pública mesmo em projeto sem responsável. A importação troca e-mails, links `mailto:` e telefones das três descrições por "o contato do projeto"; sem e-mail de contato na linha, o primeiro e-mail achado vira o contato (protegido pelo login). A prévia avisa a linha limpa. No arquivo real, 53 de 182 linhas.

### 2.3 Prazo vencido entra como histórico

Na importação, prazo anterior a hoje é aceito. O processo nasce encerrado: aparece só no filtro "incluir encerrados" e no histórico do projeto (D36). O wizard continua recusando prazo passado.

### 2.4 Contato de projeto sem responsável só com login

Nos projetos sem responsável (`unclaimed`, D68), o e-mail de contato **não sai no HTML** para quem não está logado, nem na página do projeto nem na do processo. No lugar aparece o link "Entre com sua conta UNIFEI para ver o contato", para `/entrar?next=<página>`. A decisão é do servidor (`contactForViewer`); esconder no cliente não serve. Projeto com responsável continua com o contato público (D31).

### 2.5 Prévia da importação

- **Avisos novos por linha:**
  - "Prazo encerrado: entra como histórico."
  - "Sem prazo: inscrições contínuas, fica aberto até ser encerrado."
  - "Sem link: inscrição pelo contato do projeto."
- **Coluna de prazo:** a tabela da prévia mostra "Contínuo" quando não há prazo.
- **Duplicata:** a chave continua título + link + prazo, agora com nulos possíveis.

### 2.6 Contrato e instruções para a IA

- **Colunas:** `processo_link_edital` e `processo_prazo` deixam de ser obrigatórias.
- **Regras nas instruções:**
  - Sem link, deixe vazio e ponha na descrição como se inscrever.
  - Sem prazo, deixe vazio e nunca escreva palavras no lugar da data.
  - Inclua também os processos encerrados.
  - `projeto_instituto` leva só a sigla, com até 32 caracteres.
  - `processo_area` leva uma área curta, com até 80 caracteres; listas vão para a descrição.
  - `sistemas@mail.unifei.edu.br` entra na lista de remetentes proibidos.
  - Prefira o e-mail do projeto a um e-mail pessoal.
- **Cópias:** os arquivos em `docs/importacao/` são regenerados.

## 3. Fora do escopo

- Expor a inscrição pelo contato e as inscrições contínuas no wizard.
- Reivindicação de projeto.
- Encerramento automático de processo contínuo antigo.

## 4. Riscos

- **Contínuo esquecido aberto:** um contínuo de projeto sem responsável fica aberto até alguém agir. Mitigação: a moderação pode ocultar, e o aviso de projeto sem responsável continua visível.
- **Editar um importado no wizard depois de reivindicado:** a edição exige prazo e link ou plataforma, e grava `apply_by_contact = false`. É o comportamento desejado: o dono escolhe um canal.
