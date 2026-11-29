# R7 — Salvar processos (RF14, parte "salvar")

**Data:** 2026-11-29 · **Rodada:** R7 do `docs/plans/2026-11-17-roadmap-requisitos-tcc.md` · **Backlog:** V7

## 1. Objetivo e escopo

O estudante logado salva processos para ver depois e os encontra no `/painel`. Decisão do autor (2026-11-29):
a R7 fica **só com salvar**. Ficam fora os lembretes de prazo por e-mail (os alertas por e-mail estão desligados,
D65) e o "Já me inscrevi neste edital" (`external_application_marks`, PRD RF05), que segue sem tela.

## 2. Decisões (D66)

- **Modelo:** tabela nova `saved_opportunities` (`id` uuid, `user_id`, `opportunity_id`, `created_at`), única
  por par, com índice `(user_id, created_at)`; as duas FKs com `on delete cascade`. Amplia o D17 (que só previa o
  "Já me inscrevi").
- **Quem salva o quê:** só logado; só processo **aberto** e visível ao público (`openOpportunitySql` e
  `publicOpportunitySql`) da instituição do usuário. Outro caso responde "Não encontrado" (não revela se existe).
- **Idempotente:** salvar de novo não duplica (`on conflict do nothing`); remover o que não está salvo não é erro.
- **Limite:** 50 processos salvos por pessoa. O 51º recebe "Você já tem 50 processos salvos. Remova algum para
  salvar outro." Evita crescer sem fim, sem precisar de rate limit.
- **Painel:** seção "Processos salvos", em largura total abaixo das duas metades. Mostra os salvos que continuam
  visíveis ao público: os abertos primeiro, do prazo mais próximo ao mais distante, e depois os encerrados, do
  mais recente ao mais antigo. Oculto pela moderação some da lista (a linha fica e volta se o processo voltar).
  Cada item: tile do projeto, título com link, projeto, prazo (com o destaque de "urgente" da D51) ou
  "Encerrado em …", e o botão "Remover".
- **Botões:** na página do processo, "Salvar processo" na caixa de inscrição (processo aberto, ou já salvo). Visitante
  vê um link com o mesmo texto que leva a `/entrar?next=/processo/<slug>` e volta para a página (D49). No card da
  vitrine e da página do projeto, botão só de ícone, apenas para quem está logado e em processo aberto. Os botões
  são `aria-pressed` com nome fixo ("Salvar processo" / "Salvar <título>" no card) e uma região `role="status"`
  avisa "Processo salvo." / "Processo removido dos salvos.".

## 3. Critérios de aceitação

a) o estudante salva e remove processos e os vê no painel;
b) (lembrete por e-mail: fora desta rodada);
c) processo oculto pela moderação não aparece nos salvos; processo encerrado não pode ser salvo.

## 4. Testes que provam

- **Integração (`saved-service.test.ts`):** salvar duas vezes deixa uma linha; remover; remover o que não existe;
  só o próprio usuário (o salvo de A não aparece para B, e B removendo não apaga o de A); processo encerrado, em
  `UNDER_REVIEW`, de projeto `SUSPENDED` ou de outra instituição → `NotFoundError`; o 51º → `DomainError`; lista do
  painel na ordem acima, sem o oculto pela moderação; `savedIdsAmong` devolve só os salvos entre os ids pedidos.
- **Integração (`actions.test.ts`):** sem sessão → `UNAUTHORIZED`; id inválido → `VALIDATION`.
- **Unidade:** `schema.test.ts` com o índice único.
- **E2E (`salvar.spec.ts`):** logado salva pela página do processo, vê no painel, remove no painel; salva pelo card
  da vitrine; visitante clica em "Salvar processo" e cai no login com `next` da página.
