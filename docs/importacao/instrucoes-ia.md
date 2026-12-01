# Instruções para gerar a planilha de importação do Vértice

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
   remetentes genéricos (`divulgacao@unifei.edu.br`, `sistemas@mail.unifei.edu.br`) **não** servem como contato
   do projeto. Se a mensagem traz o e-mail do projeto e o e-mail pessoal de alguém, prefira o do projeto. Se a
   mensagem não traz nenhum e-mail de contato, deixe a célula vazia: a linha entra se tiver link (regra 4).
4. **Link do edital:** precisa começar com `https://`. Se o e-mail traz o link sem protocolo (ex.:
   `www.lna.br/l/pci`), escreva-o com `https://` na frente. Encurtadores (ex.: `https://bit.ly/...`) são aceitos.
   Link `http://` não é aceito. Inscrição pelo Instagram ("link na bio"): use o link do perfil (ex.:
   `https://instagram.com/equipe`). **Sem link** (inscrição por e-mail, WhatsApp, QR code), deixe a célula
   vazia e escreva em `processo_descricao` como se inscrever: o processo aparece como "inscrição pelo contato do
   projeto". Nas descrições, **nunca copie e-mail nem telefone** de pessoas (ex.: escreva "envie mensagem para o
   contato do projeto"): o contato fica protegido, a descrição não. O que sobrar, a importação troca por "o contato do
   projeto". Linha sem link e sem e-mail de contato volta
   como erro, porque não há como se inscrever.
5. **Quem pode se candidatar:** inclua só oportunidades a que **alunos da UNIFEI** podem se candidatar. Chamada de
   outra instituição aberta a alunos entra com `projeto_categoria = OUTRO`. Vagas só para graduados, profissionais,
   servidores ou pós-graduandos ficam de fora.
6. **O que não é processo seletivo fica de fora:** resultados, convocações, listas de aprovados, eventos, palestras,
   cursos e avisos sem inscrição.
7. **Prazo:** inclua também os processos com prazo já vencido; eles entram como histórico do projeto. Se o
   processo não tem prazo (fluxo contínuo), deixe `processo_prazo` **vazio**: nunca escreva palavras como
   "indeterminado" no lugar da data. Vazio vira "inscrições contínuas", a não ser que o comunicado tenha mais de
   90 dias: aí o processo entra encerrado. Por isso, preencha sempre `origem_data` com a data do e-mail.
8. **Mesmo edital em vários e-mails** (divulgação, prorrogação, retificação): gere **uma linha só**, com a
   informação mais recente (ex.: o prazo prorrogado).
9. **Mesmo projeto em linhas diferentes:** escreva `projeto_nome` exatamente igual em todas elas.
10. **Textos:** as descrições aceitam Markdown simples (negrito, itálico, listas e links `https://`). HTML não é
    aceito. Copie o conteúdo relevante do e-mail com fidelidade; reorganizar em lista é permitido, acrescentar
    informação não é.
11. **Datas:** use `DD/MM/AAAA`. Se o e-mail traz dia e mês sem o ano, use o ano que deixa a data como a próxima
    ocorrência depois da data do e-mail; se continuar ambíguo, deixe vazio.
12. **Tags:** classifique o processo com poucos termos curtos tirados do próprio conteúdo (ex.: `Ensino`,
    `Robótica`, `Python`). No máximo 10 por coluna.
13. **Tamanhos:** respeite os limites da tabela de colunas. Em `projeto_instituto`, só a sigla; em
    `processo_area`, uma área curta. Listas longas vão para a descrição.

## Formato do arquivo

- CSV em **UTF-8**, separador **vírgula** (não ponto e vírgula).
- A primeira linha é o cabeçalho, com exatamente os nomes de coluna abaixo.
- Campo que contém vírgula, aspas ou quebra de linha vai entre aspas duplas; aspas dentro dele são escritas
  duplicadas (`""`).
- Listas dentro de uma célula usam `;` (ex.: `FIS;MAT`).
- Booleanos: `SIM` ou `NAO`.
- No máximo 200 linhas de processos por arquivo e 1 MB.

## Colunas

Colunas marcadas com **\*** são obrigatórias.

| Coluna | Conteúdo | Formato e limite |
|---|---|---|
| `projeto_nome`\* | Nome do projeto, programa, grupo ou equipe | 3 a 140 caracteres |
| `projeto_sigla` | Sigla do projeto, se houver | até 20 |
| `projeto_categoria`\* | Categoria do projeto | um código da tabela "Categorias" |
| `projeto_instituto` | Sigla do instituto ou órgão da UNIFEI (ex.: `IESTI`, `IMC`, `PRG`), nunca o nome por extenso | até 32 |
| `projeto_coordenador` | Professor coordenador, tutor ou orientador, como aparece no e-mail | até 120 |
| `projeto_descricao_curta`\* | Uma ou duas frases resumindo o projeto, com base no e-mail | até 280 |
| `projeto_descricao` | Descrição mais longa do projeto | Markdown, até 5000 |
| `projeto_email_contato` | E-mail de contato que aparece na mensagem; vazio se não houver (veja a regra 3) | e-mail válido |
| `projeto_site` | Site do projeto | `https://`, até 255 |
| `projeto_instagram` | Instagram do projeto | `https://`, até 255 |
| `processo_titulo`\* | Título do processo (ex.: "Seleção de bolsistas — Edital nº 12/2026") | 5 a 160 |
| `processo_descricao`\* | O que o processo oferece e pede: atividades, vagas, público, requisitos | Markdown, até 5000 |
| `processo_area` | Área ou subsistema da vaga, curto (ex.: "Telemetria"); lista de várias áreas vai na descrição | até 80 |
| `processo_vagas` | Número total de vagas | inteiro de 1 a 99; vazio = 1 |
| `processo_prazo` | Último dia das inscrições; vazio = inscrições contínuas (veja a regra 7) | `DD/MM/AAAA` |
| `processo_link_edital` | Link do edital ou da página de inscrição; vazio = inscrição pelo contato do projeto (veja a regra 4) | `https://`, até 500 |
| `processo_bolsa` | Tipo de vaga | `VOLUNTARIO`, `BOLSA` ou `AMBOS`; vazio = `VOLUNTARIO` |
| `processo_agencia` | Agência ou programa de fomento (ex.: `CNPq`, `FAPEMIG`, `PIBIC`) | até 64 |
| `processo_valor_bolsa` | Valor mensal da bolsa em reais | ex.: `700,00` |
| `processo_horas_semanais` | Carga horária semanal | inteiro de 4 a 20 |
| `processo_abertura` | Primeiro dia das inscrições | `DD/MM/AAAA` |
| `processo_entrevista_inicio` | Início das entrevistas ou dinâmicas | `DD/MM/AAAA` |
| `processo_entrevista_fim` | Fim das entrevistas ou dinâmicas (exige o início) | `DD/MM/AAAA` |
| `processo_resultado` | Data do resultado | `DD/MM/AAAA`, não antes do prazo |
| `processo_inicio_atividades` | Início das atividades | `DD/MM/AAAA`, não antes do prazo |
| `processo_cursos` | Cursos que podem se candidatar | códigos da tabela "Cursos" separados por `;`; vazio = todos |
| `processo_periodo_minimo` | Período mínimo do curso | inteiro de 1 a 12 |
| `processo_disponibilidade` | Disponibilidade de horário exigida | até 200 |
| `processo_sem_acumulo_bolsa` | O edital proíbe acumular com outra bolsa? | `SIM` ou `NAO`; vazio = `NAO` |
| `tags_tema` | Temas centrais | nomes separados por `;`, até 10 |
| `tags_habilidades_desejadas` | Habilidades desejáveis | nomes separados por `;`, até 10 |
| `tags_habilidades_desenvolvidas` | O que o aluno vai aprender | nomes separados por `;`, até 10 |
| `origem_assunto` | Assunto do e-mail de origem | texto (não é publicado) |
| `origem_data` | Data do e-mail de origem | `DD/MM/AAAA` (não é publicado) |

## Categorias (`projeto_categoria`)

| Código | Significado |
|---|---|
| `IC` | Iniciação científica (PIBIC, PIVIC, FAPEMIG, CNPq) |
| `EXTENSAO` | Projeto de extensão |
| `PROJETO_ESPECIAL` | Equipe de competição ou projeto especial (Baja, Fórmula, Aerodesign…) |
| `PET` | Programa de Educação Tutorial |
| `EMPRESA_JUNIOR` | Empresa júnior |
| `LABORATORIO` | Laboratório ou grupo de pesquisa ou estudo |
| `OUTRO` | Qualquer outro caso, inclusive chamadas externas abertas a alunos |

## Cursos (`processo_cursos`)

Use só estes códigos. Quando o edital restringe a uma habilitação que não está na lista (ex.: "só licenciatura"),
use o código do curso e explique a restrição em `processo_descricao`.

| Código | Curso |
|---|---|
| `CCO` | Ciência da Computação |
| `ECO` | Engenharia de Computação |
| `SIN` | Sistemas de Informação |
| `EEL` | Engenharia Eletrônica |
| `ECA` | Engenharia de Controle e Automação |
| `ELT` | Engenharia Elétrica |
| `ETEL` | Engenharia de Telecomunicações |
| `EME` | Engenharia Mecânica |
| `EMA` | Engenharia Mecânica Aeronáutica |
| `EMAT` | Engenharia de Materiais |
| `EPR` | Engenharia de Produção |
| `ADM` | Administração |
| `EAM` | Engenharia Ambiental |
| `ECV` | Engenharia Civil |
| `EHD` | Engenharia Hídrica |
| `EQA` | Engenharia Química |
| `EBP` | Engenharia de Bioprocessos |
| `EEN` | Engenharia de Energia |
| `FIS` | Física |
| `MAT` | Matemática |
| `QUI` | Química |

## Exemplo

E-mail:

> Informamos que foi publicado o Edital PET nº 593/2026 – PRG, referente ao processo seletivo de alunos para o PET
> Formação de Professores em Ciências Exatas. 03 vagas para bolsistas e 04 vagas para não bolsistas. Para alunos dos
> cursos de Licenciatura em Física ou Licenciatura em Matemática. Inscrições: de 14/12/2026 a 11/03/2027. Tutor:
> Professor Adhimar Flávio Oliveira. O edital e os anexos estão disponíveis no link https://bit.ly/PETUnifei

Linha gerada (veja o arquivo `modelo-importacao.csv`). Atenção: esse e-mail **não traz e-mail de contato**. O modelo
usa `contato-ficticio@unifei.edu.br` só para ilustrar o formato; na vida real essa célula ficaria **vazia** e a
linha voltaria como erro na importação.

Devolva apenas o conteúdo do CSV, com exatamente o cabeçalho do modelo.
