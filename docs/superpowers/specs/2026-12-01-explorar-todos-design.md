# Explorar todos os processos (D70)

Reformulação de como a vitrine mostra os processos encerrados. Pedido do autor em 2026-12-01, depois da importação
real (D69): 185 processos, só 3 abertos.

## 1. Por quê

- **A maioria dos projetos aceita voluntários a qualquer momento.** O processo seletivo é só a formalização do
  ingresso. Um projeto com processo encerrado continua sendo um lugar onde o aluno pode participar.
- **A vitrine escondia isso.** Abrir o site e ver 3 processos, com o resto atrás de uma caixinha "Incluir encerrados"
  no fim do painel de filtros, não convida o aluno a procurar.
- **O que se quer:** que o aluno se sinta à vontade para explorar todos os projetos que já abriram processo, e que
  saiba que pode falar com eles.

## 2. O que muda

### 2.1 "Explorar todos" junto das abas

- **Nas abas de situação**, depois de "Abertos", "Encerram em 7 dias" e "Abrem em breve", entra a opção
  **"Explorar todos"**. Ela fica separada das outras por um divisor e tem o ícone de bússola.
- **O que mostra:** todos os processos públicos, abertos e encerrados (`situacao=todos`).
- **Contador:** abertos + encerrados, respeitando a busca e os filtros.
- **Ordem:** os abertos sempre vêm antes (a D36 continua valendo: encerrado nunca passa à frente de aberto). Em
  "Mais recentes", os encerrados vão do que encerrou há menos tempo ao mais antigo (`coalesce(closed_at,
  deadline_at)`), e não pela data de cadastro, que é igual em todos os importados.
- **A caixinha "Incluir encerrados" e a etiqueta "Incluindo encerrados" saem.** O link antigo `encerrados=1` continua
  funcionando e abre "Explorar todos".
- **Título da lista nessa aba:** "N processos, abertos e anteriores".
- **Aviso no topo da aba:** "Muitos projetos aceitam voluntários fora do período de seleção. Nos encerrados, abra o
  processo e fale com a equipe do projeto."

### 2.2 Convite no fim da lista de abertos

- **Onde:** nas abas "Abertos", "Encerram em 7 dias" e "Abrem em breve", quando há encerrados que combinam com a
  busca e os filtros. Aparece depois da lista, só na última página. Com a lista vazia, aparece abaixo do estado vazio.
- **Título:** "Não encontrou o que procurava?"
- **Texto:**
  - sem busca nem filtro: "Muitos projetos aceitam voluntários fora do período de seleção. P projetos já abriram
    processo por aqui: conheça o que eles fazem e fale com a equipe.";
  - com busca ou filtro: "Muitos projetos aceitam voluntários fora do período de seleção. N processos anteriores
    combinam com a sua busca: conheça os projetos e fale com a equipe."
- **Botão:** "Explorar todos os processos", que leva a `situacao=todos` com a mesma busca e os mesmos filtros.
- **Visual:** card branco com até 4 quadrados de projeto (os que encerraram há menos tempo) sobrepostos, na cor da
  categoria. É o que dá a cara da identidade Ipê ao convite.

### 2.3 Card de processo encerrado

O rodapé do card encerrado deixa de mostrar a forma de inscrição e o "Publicado há…" (nos importados, essa data é a
da importação, não a do processo). No lugar entra "Pergunte ao projeto sobre novas vagas", com ícone de conversa.

### 2.4 Página do processo encerrado

- **Bloco lateral:** abaixo de "Processo encerrado em …", entra o texto "Muitos projetos aceitam voluntários fora do
  período de seleção. Pergunte à equipe sobre novas vagas."
- **Contato:** o e-mail de contato do projeto, ou o link "Entre com sua conta UNIFEI para ver o contato". Segue a regra
  da D69 (`contactForViewer`).
- **Link para o projeto:** o link vira "Ver o projeto e outros processos".

## 3. Fora do escopo

- Diretório só de projetos (`/projetos`). O processo continua sendo a unidade da lista.
- Afirmar que um projeto específico aceita voluntários. O texto diz "muitos projetos" e convida a perguntar.

## 4. Riscos

- **Aluno escreve para projeto que não recebe ninguém agora.** O texto não promete vaga; convida a perguntar.
- **Quatro abas no celular.** A barra quebra linha em vez de rolar, para "Explorar todos" não ficar fora da tela; no
  desktop, o divisor deixa claro que é outra coisa.
