# Roadmap: requisitos que surgiram na escrita do TCC

> **Para agentes:** este arquivo **não é** um plano de implementação executável. É o índice das rodadas.
> Cada rodada começa com `superpowers:brainstorming` e só vira código depois de ter spec e plano
> próprios (ritual abaixo). **Uma rodada por vez.** Não junte rodadas numa mesma branch.

**Origem:** `~/projetos/tcc-texto/BACKLOG-VERTICE.md` (2026-11-17), itens V1–V8, que vêm da seção 4.4
do TCC (`@tbl-rf`, `@tbl-rnf`). Este roadmap copia os critérios de aceitação de lá e acrescenta o que
a conferência do código (commit `8d245e1`) revelou. Se os dois divergirem, o backlog do TCC manda
nos critérios; `docs/DECISIONS.md` manda nas decisões técnicas.

**Para que serve no TCC:** a seção 4.6 classifica cada requisito como atendido, parcialmente atendido
ou não atendido, conferindo na tela os critérios de aceitação. Cada critério deve ter um teste
(unidade, integração ou Playwright), porque a contagem de testes também entra na 4.6. O que não
for feito sai como "não atendido", sem mudar a 4.4.

---

## Andamento

Atualize esta tabela ao fechar cada rodada (passo 9 do ritual).

| Rodada | Item | Requisito | Tamanho | Depende de | Spec | Plano | Estado |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R0 | Linha de base | — | P | — | — | — | feito (2026-11-17) |
| R1 | V1 Links de salto e atalhos | RNF02 | P | R0 | `2026-11-17-atalhos-acessibilidade-design.md` | `2026-11-17-atalhos-acessibilidade.md` | feito (2026-11-17) |
| R2 | V2 Alto contraste | RNF02 | P/M | R1 | `2026-11-17-alto-contraste-design.md` | `2026-11-17-alto-contraste.md` | feito (2026-11-17) |
| R3 | V3 axe-core, zoom 200%, confirmação | RNF02 | M | R2 | `2026-11-17-axe-zoom-confirmacao-design.md` | `2026-11-17-axe-zoom-confirmacao.md` | feito (2026-11-17) |
| R4 | V4 Perfil e onboarding | RF12 (1) | G | R0 | `2026-11-18-perfil-onboarding-design.md` | `2026-11-18-perfil-onboarding.md` | feito (2026-11-18) |
| R5 | V5 Motor de compatibilidade | RF12 (2) | G | R4 | `2026-11-18-motor-compatibilidade-design.md` | `2026-11-18-motor-compatibilidade.md` | feito (2026-11-18) |
| R6 | V6 Alertas por e-mail + agendador | RF13 | G | R5 | `2026-11-18-alertas-email-design.md` | `2026-11-18-alertas-email.md` | feito (2026-11-18), desligado (D65) |
| R7 | V7 Salvar e lembretes de prazo | RF14 | M/G | R6 | `2026-11-29-salvar-processos-design.md` | `2026-11-29-salvar-processos.md` | feito (2026-11-29), só salvar (D66) |
| R8 | V8 Seed de demonstração e capturas | 4.6 | M | R7 | `2026-11-29-seed-demo-capturas-design.md` | `2026-11-29-seed-demo-capturas.md` | feito (2026-11-29) |

P = uma sessão; M = uma a duas; G = duas ou mais. Se o prazo apertar, a ordem de corte é de baixo
para cima entre R7, R6 e R5: R1–R3 fecham o RNF02 inteiro, e R4 sozinho já deixa o RF12 "parcialmente
atendido".

## Ritual de cada rodada

Siga na ordem. Cada passo tem um resultado que dá para conferir.

1. **Abrir a rodada.** `git switch main && git pull`, depois `superpowers:using-git-worktrees` (ou
   `git switch -c feat/<tema>`). Leia a seção da rodada aqui e o item correspondente no backlog do TCC.
2. **Brainstorming** (`superpowers:brainstorming`). Leve as "Decisões a fechar" da rodada; cada uma
   sai decidida pelo autor ou com a recomendação aceita. Nada de código nesta etapa.
3. **Spec** em `docs/superpowers/specs/2026-MM-DD-<tema>-design.md`, com os critérios de aceitação
   copiados desta página e o teste que prova cada um.
4. **Plano** (`superpowers:writing-plans`) em `docs/plans/2026-MM-DD-<tema>.md`. Preencha as colunas
   Spec e Plano da tabela acima.
5. **Execução** com `superpowers:subagent-driven-development` (ou `executing-plans`), sempre em TDD
   (`superpowers:test-driven-development`): teste que falha antes do código de produção.
6. **Docs do produto.** Atualize `docs/PRD.md` (o que mudou no comportamento) e registre as decisões
   em `docs/DECISIONS.md`. **Próximo número livre: D68**; quem registrar, atualize esta linha.
7. **Verificação** (`superpowers:verification-before-completion`):
   `pnpm lint && pnpm tsc --noEmit && pnpm test:unit && pnpm test:integration && pnpm test:e2e`.
   Anote os números de arquivos e testes aprovados de cada suíte na seção "Registro para a 4.6".
8. **Revisão e integração.** `superpowers:requesting-code-review` e depois
   `superpowers:finishing-a-development-branch`.
9. **Fechar a rodada.** Marque "feito" na tabela, com a data, e anote no item do backlog do TCC o
   commit e o que ficou de fora (vira texto da 4.6).

**Prompt para abrir uma rodada** (cole numa sessão nova):

> Vamos fazer a rodada RN do `docs/plans/2026-11-17-roadmap-requisitos-tcc.md`. Siga o ritual da
> página a partir do passo 1. Comece pelo brainstorming com as decisões a fechar listadas lá.

---

## R0. Linha de base (sem funcionalidade nova)

**Por quê:** o backlog registra que as suítes de integração (37 arquivos) e ponta a ponta (12) não
foram executadas em 2026-11-16. Antes de mexer, é preciso saber o que já passa, para que nenhuma
falha antiga seja confundida com regressão das rodadas seguintes.

- Subir o Postgres de teste (`docker compose up -d`) e rodar as quatro verificações do passo 7.
- Corrigir só o que impede a suíte de rodar (ambiente, seed de teste). Falha de produto vira item
  anotado aqui, e não conserto escondido.
- Anotar os números em "Registro para a 4.6".
- Sem brainstorming nem spec: é manutenção. Um commit `chore:` se algo precisar mudar.

**Pronto quando:** as três suítes rodam até o fim e os números estão anotados.

## R1. Links de salto e teclas de atalho (V1, RNF02)

**Estado verificado no código:**
- Há **um só layout**, `src/app/layout.tsx`, que já envolve tudo em `<main className="flex-1">`
  (inclusive `/admin`, que não tem layout próprio). Basta mexer nele e no cabeçalho.
- O menu é `<nav aria-label="Principal" className="hidden … sm:flex">` em
  `src/components/layout/site-header.tsx`: **no celular ele fica oculto**, e um link "Pular para o
  menu" levaria a um elemento invisível.

**Decisões a fechar:**
1. Destino do "Pular para o menu" no celular. Recomendação: o salto aponta para um contêiner do
   cabeçalho que existe nas duas larguras (o `<nav id="menu">` passa a envolver também o gatilho do
   menu móvel), em vez de mirar o `<nav>` oculto.
2. Componente: `src/components/layout/skip-links.tsx`, renderizado como primeiro filho do `<body>`.

**O que fazer:** links "Pular para o conteúdo" (`accesskey="1"`) e "Pular para o menu"
(`accesskey="2"`), ocultos até receberem foco (`sr-only focus:not-sr-only`, com estilo do
DESIGN_SYSTEM); `<main id="conteudo" tabindex="-1">` e `id="menu"` no menu.

**Critérios de aceitação (do backlog):**
a) na vitrine, na página do processo, em `/publicar` e no Kanban, o primeiro Tab mostra o link;
b) Enter no link leva o foco ao conteúdo principal (ou ao menu);
c) o link não aparece para quem usa mouse sem foco por teclado;
d) em todos os layouts, a tecla de atalho 1 leva o foco ao conteúdo principal e a 2, ao menu.

**Testes:** `e2e/acessibilidade-atalhos.spec.ts` com Tab, checagem de `document.activeElement`
após Enter, atributos `accesskey` e foco depois de acionar cada link, nas quatro páginas do item (a).
Inclua a largura de celular para o "Pular para o menu".

**Registrar na 4.6:** no Chrome do Linux, Alt+1…Alt+8 trocam de aba e podem tomar a tecla antes da
página. Conferir manualmente no Chrome e no Firefox e anotar o resultado aqui.

## R2. Alto contraste (V2, RNF02)

**Estado verificado:** os tokens de cor são variáveis CSS em `src/app/globals.css` (D28); o modo
escuro está fora do MVP. O `<html>` é montado no `RootLayout`.

**Decisões a fechar:**
1. Paleta. Opções do backlog: preto/branco/amarelo, à moda do eMAG, ou versão escura da identidade
   Ipê. Recomendação: fundo preto, texto branco, amarelo `ipe` em fundos e foco, que é a convenção
   que o eMAG espera e deixa os 7:1 fáceis de garantir. As cores por categoria viram borda e ícone, sem
   preenchimento.
2. Lugar do botão. Recomendação: no rodapé (`site-footer.tsx`) e, no celular, também no menu,
   para não disputar espaço com "Publicar processo" no cabeçalho.
3. Como aplicar sem piscar. Ler o cookie com `cookies()` no `RootLayout` torna todas as páginas
   dinâmicas; conferir no brainstorming se elas já são (sessão no cabeçalho). Se forem, cookie no
   servidor resolve. Se não, a alternativa é um script inline mínimo no `<head>`.

**O que fazer:** `data-contrast="high"` no `<html>`, bloco `[data-contrast="high"] { --… }` no
`globals.css`, botão com `aria-pressed`, cookie `vertice-contrast` e `@media (prefers-contrast: more)`
quando não houver cookie. Registrar em DECISIONS (complementa a D28).

**Critérios de aceitação (do backlog):**
a) o botão alterna o modo em todas as páginas e a escolha persiste entre visitas;
b) textos, botões, selos de categoria e prazo e o foco continuam legíveis no modo;
c) o botão funciona por teclado e informa o estado a leitores de tela.

**Testes:** Playwright (alternar, recarregar, conferir `data-contrast` e `aria-pressed`; emular
`prefers-contrast: more` via `page.emulateMedia({ contrast: "more" })` sem cookie). Teste de unidade
que lê os pares de tokens do modo e verifica razão ≥ 7:1 (função de luminância relativa da WCAG),
que é a evidência de (b) para a 4.6.

## R3. axe-core, zoom de 200% e confirmação antes do envio (V3, RNF02)

**Estado verificado:**
- `src/components/applications/apply-form.tsx` envia direto. Não há diálogo de confirmação nele
  nem em `src/components/projects/publish-wizard.tsx` (nenhuma ocorrência de `AlertDialog`/`confirm`).
- O padrão de confirmação do projeto já existe: `src/components/ui/alert-dialog.tsx`,
  `projects/confirm-action-button.tsx` e o segundo passo "Confirmar resultado" de `move-dialog.tsx`
  (D48). Reutilize em vez de inventar.

**Decisões a fechar:**
1. Confirmação: diálogo com resumo (recomendado, igual ao D48) ou passo de revisão na própria página.
   No wizard de publicação, o passo final pode já ser uma revisão; nesse caso o diálogo só confirma.
2. O que fazer com violações do axe que não couberem na rodada: corrigir as `serious`/`critical` e
   registrar as demais numa lista de exceções no próprio teste, com motivo (vira texto da 4.6).

**O que fazer, em três tarefas separadas no plano:**
(a) adicionar `@axe-core/playwright` (dev) e um helper `expectNoAxeViolations(page)` em
`e2e/helpers.ts`, aplicado às sete páginas do backlog (página inicial com filtros, processo, publicar,
candidatar, "Minhas candidaturas", "Candidatos", painel). Registrar a dependência em DECISIONS;
(b) teste de zoom: viewport de 640 px de largura (equivale a 1280 px com zoom de 200%) e
verificação de que `document.documentElement.scrollWidth <= clientWidth` nessas páginas, depois a
correção das quebras;
(c) confirmação na candidatura e na publicação, mostrando o que será enviado ou publicado.

**Critérios de aceitação (do backlog):**
a) nenhuma página principal perde conteúdo ou função a 200% (sem rolagem horizontal no corpo);
b) candidatura e publicação pedem confirmação antes de gravar;
c) a verificação do axe-core roda nessas páginas; violações encontradas são corrigidas ou registradas.

**Testes:** `e2e/acessibilidade-axe.spec.ts`, `e2e/zoom-200.spec.ts`; ajustar `candidatura.spec.ts` e
`publicar.spec.ts` para passar pelo diálogo e incluir um caso "Voltar não grava nada".

## R4. Perfil do estudante e onboarding (V4, RF12 parte 1)

**Estado verificado:**
- Schema pronto: `student_profiles` (`src/db/schema/users.ts`) e `student_tags` com
  `INTEREST | KNOWN_SKILL | WANT_TO_LEARN` e `proficiency_level` 1–3 (`src/db/schema/tags.ts`).
- **Atenção:** `src/lib/applications/service.ts:130` já faz upsert em `student_profiles` a cada
  candidatura. Como `email_alerts_enabled` tem `default(true)`, **todo estudante que já se candidatou
  está hoje com alertas ligados sem ter optado.** Isso precisa ser corrigido na migration desta rodada,
  antes de existir qualquer envio (R6).
- Já existe combobox de tags (`src/components/tags/tag-combobox.tsx`) para reaproveitar.

**Decisões a fechar:**
1. Consentimento dos alertas (LGPD, RF13). Recomendação: migration que muda o default para `false`
   **e** faz `UPDATE student_profiles SET email_alerts_enabled = false` nas linhas existentes; o
   onboarding pergunta explicitamente com uma caixa desmarcada. Registrar em DECISIONS.
2. Rotas. Recomendação: `src/app/(student)/onboarding/page.tsx` (3 passos, pulável) e
   `src/app/(student)/perfil/page.tsx` (edição). Para onde o primeiro login redireciona e como "pular"
   é lembrado (`onboarding_completed = true` mesmo pulando, ou um campo à parte).
3. Escopo do "perfil profundo" do PRD RF02.2 (bio, links, objetivo de carreira, indicador de
   completude). Recomendação: entra só o que o RF12 exige (curso, interesses, as duas listas de
   habilidades com proficiência) mais os campos que a candidatura já pede; o resto fica como trabalho
   futuro na 4.6.
4. A candidatura pré-preenchida continua editável e, ao enviar, atualiza o perfil (comportamento atual)
   ou deixa de escrever nele? Recomendação: continua atualizando, já que o usuário vê os dados.

**O que fazer:** schema Zod em `src/lib/validation/`, serviço `src/lib/profile/` (ler e gravar perfil e
tags numa transação), actions em `src/actions/profile.actions.ts`, as duas páginas, link "Meu perfil"
no `user-menu-items.ts` e `apply-form.tsx` pré-preenchido.

**Critérios de aceitação (do backlog):**
a) o estudante registra curso, interesses e as duas listas de habilidades e as edita depois;
b) a candidatura aproveita o perfil;
c) o perfil não aparece em rota pública (RNF04).

**Testes:** unidade do schema Zod; integração do serviço (grava, edita, troca de lista, só o próprio
usuário altera o próprio perfil); integração da migration (linha antiga passa a `false`); e2e
`onboarding.spec.ts` (fazer, pular, editar depois, candidatura preenchida) e checagem de que `/perfil`
sem sessão leva ao login.

## R5. Motor de compatibilidade (V5, RF12 parte 2)

**Estado verificado:** a especificação é normativa e completa em `docs/ARCHITECTURE.md §5`
(fórmula, ρ, Φ, faixas, `MatchResult`) e nas decisões D7–D13; não existe `src/lib/matching/`;
`applications.match_score_snapshot` aceita nulo (D45). Relações das vagas: `THEME`, `DESIRED_SKILL`,
`DEVELOPED_SKILL`. O texto do TCC exige **regras explícitas, sem IA**.

**Decisões a fechar:**
1. Ordenação "Maior compatibilidade" com paginação: o score é calculado em memória (D13), então a
   consulta precisa trazer todas as vagas abertas que passam pelos filtros, ordenar e só então
   paginar. Confirmar que o volume (centenas) permite e definir o teto.
2. Combinação com a busca textual: com termo de busca, "Maior compatibilidade" substitui a relevância
   ou desempata? Recomendação: substitui, e a relevância continua sendo o padrão.
3. Textos dos motivos (copy) e onde o selo aparece no card sem quebrar o layout Ipê (D51). As cores
   de faixa foram definidas na D25, que a D51 substituiu: escolher o token novo no brainstorming.
4. Perfil vazio ou incompleto: sem selo, com convite para completar o perfil.

**O que fazer, em tarefas separadas:**
(a) `src/lib/matching/engine.ts` com `calculateOpportunityMatch(student, opportunity): MatchResult`,
função pura, sem I/O, com os tipos de entrada definidos no próprio módulo;
(b) carregador que monta essas entradas a partir do banco (`src/lib/matching/load.ts`);
(c) selo "NN% compatível" com até 3 motivos em `opportunity-card.tsx` e na página do processo, só
para quem tem perfil;
(d) opção "Maior compatibilidade" no `sort-select.tsx` e na consulta da vitrine, só com perfil;
(e) gravar `match_score_snapshot` em `src/lib/applications/service.ts` na candidatura.

**Critérios de aceitação (do backlog):**
a) com perfil preenchido, os cards mostram percentual e motivos coerentes com o perfil;
b) a ordenação por compatibilidade aparece só para quem tem perfil;
c) curso não elegível reduz o percentual e gera aviso (D9);
d) a candidatura grava o snapshot.

**Testes:** unidade do motor cobrindo cada termo da fórmula com valores calculados à mão: vaga
sem `DESIRED_SKILL` (peso todo para `S_learn`), ρ sem proficiência = 0.7, Φ = 0.45 com `WARNING`,
bolsa 0.25, limites 0 e 100, faixas 80/50, no máximo 3 motivos, determinismo. Integração da ordenação
e do snapshot; e2e com usuário com perfil (selo visível) e visitante (sem selo, sem a opção de ordenar).

## R6. Alertas por e-mail de novas oportunidades compatíveis (V6, RF13)

**Estado verificado:**
- `src/lib/email/send.ts` só aceita `{ to, subject, react }`: **não há como mandar cabeçalhos**, e o
  `List-Unsubscribe` exige estender `sendEmail` (o Resend aceita `headers`).
- Não há agendador na aplicação. Na VM, o cron do usuário `deploy` roda só `deploy/bin/backup.sh`.
  A imagem `migrate` já traz `tsx` (D47) e o `.env` é regravado pelo `deploy/bin/deploy.sh`.
- O descadastro por token HMAC sem tabela já está decidido (D20).

**Decisões a fechar (valem também para R7):**
1. Mecanismo de disparo. Opções do backlog: (a) `after()` na publicação; (b) script agendado no cron
   da VM rodando na imagem `migrate`; (c) *digest* diário. Recomendação do backlog, mantida aqui: **(b)**,
   um só mecanismo para alertas e lembretes. Frequência sugerida: a cada hora.
2. Deduplicação ("o mesmo processo não gera alerta duplicado"). Recomendação: tabela
   `opportunity_alert_deliveries (user_id, opportunity_id, sent_at)` com índice único, inserida
   **antes** do envio na mesma lógica de "reservar e enviar"; evita reenvio se o script rodar duas vezes.
3. Limite de envios por pessoa (por dia) e por execução, por causa do limite do Resend.
4. Descadastro: rota `GET /descadastro?token=` com página de confirmação e `POST` para o one-click do
   RFC 8058 (`List-Unsubscribe-Post: List-Unsubscribe=One-Click`). O token deve expirar ou não?
   Segredo novo no Environment `production` do GitHub e no `env.ts`.

**O que fazer:** `src/lib/email/unsubscribe-token.ts` (assinar e verificar), `headers` opcional em
`sendEmail`, template `new-opportunity-alert.tsx` com os motivos do motor (R5), serviço
`src/lib/alerts/` que seleciona processos publicados desde a última execução e perfis com
`email_alerts_enabled`, calcula o score e envia para quem tiver ≥ 80 (D12), script
`src/jobs/send-alerts.ts` + `pnpm jobs:alerts`, linha do cron e passo no `docs/DEPLOY.md`, e um
controle de alertas na página de perfil (R4).

**Critérios de aceitação (do backlog):**
a) estudante que optou e tem score ≥ 80 recebe o e-mail; quem não optou não recebe;
b) o link de descadastro desliga os alertas sem login;
c) o mesmo processo não gera alerta duplicado para a mesma pessoa.

**Testes:** unidade do token (válido, adulterado, de outro usuário); integração do serviço com
`sendEmail` substituído por um dublê (quem optou e quem não optou, score 79 e 80, segunda execução não
reenvia, processo oculto pela moderação não alerta); e2e do descadastro sem sessão.

## R7. Salvar oportunidades, lembretes de prazo e "Já me inscrevi" (V7, RF14)

**Estado verificado:** `external_application_marks` existe em `src/db/schema/applications.ts`
("Já me inscrevi neste edital", PRD RF05), sem tela. Processo oculto pela moderação fica
`UNDER_REVIEW`; projeto oculto, `SUSPENDED` ou `UNDER_REVIEW` (D46). Limiar de "urgente": 3 dias (D51).

**Decisões a fechar:**
1. Modelo: (a) tabela nova `saved_opportunities` ou (b) generalizar `external_application_marks`.
   Recomendação do backlog, mantida: **(a)**. Registrar em DECISIONS que o RF14 amplia o D17.
2. Antecedência do lembrete. Recomendação: 3 dias, igual ao "urgente"; um lembrete por processo salvo,
   deduplicado por `reminded_at` na própria linha salva.
3. O lembrete respeita `email_alerts_enabled` ou tem opção própria? Recomendação: opção própria
   (quem salvou pediu o lembrete), com descadastro pelo mesmo mecanismo de token da R6.
4. Visitante clica em "Salvar": login e volta para a página (mesmo padrão de `/publicar`, D49).

**O que fazer:** schema e migration, serviço e actions (salvar, remover, marcar "Já me inscrevi"),
botões no card e na página do processo, seção "Salvos" no `/painel` e "Já me inscrevi" em "Minhas
candidaturas", template `deadline-reminder.tsx` e mais um passo no script de jobs da R6
(`pnpm jobs:alerts` passa a rodar alertas e lembretes, ou ganha `jobs:reminders`).

**Critérios de aceitação (do backlog):**
a) o estudante salva e remove processos e os vê no painel;
b) recebe um lembrete antes do encerramento de cada processo salvo ainda aberto;
c) processo encerrado ou oculto pela moderação não gera lembrete.

**Testes:** integração do serviço (salvar duas vezes é idempotente, remover, só o próprio usuário),
integração dos lembretes (dentro da janela, fora dela, encerrado, `UNDER_REVIEW`, projeto `SUSPENDED`,
segunda execução não reenvia) e e2e de salvar, ver no painel e remover.

## R8. Seed de demonstração e capturas para a 4.6 (V8)

**Estado verificado:** `src/db/seed-demo.ts` não tem processo de extensão aberto ("Demo Monitor de
oficinas" está encerrado e com projeto arquivado) nem processo aberto ao curso de Física.

**O que fazer:**
1. Acrescentar ao `seed-demo` (idempotente, com slugs `demo-…`): (a) projeto de extensão ativo com
   processo aberto, voluntário, sem período mínimo, elegível para Física; (b) IC com bolsa, elegível
   para Física, com prazo em até 7 dias; (c) estudante de demonstração com perfil (Física, interesses e
   habilidades que casem com (b)), uma candidatura enviada e um processo salvo; (d) processo com
   seleção pela plataforma e três ou quatro candidatos fictícios em etapas diferentes. Teste de
   integração: rodar o seed duas vezes não duplica nada.
2. Conferir RF01–RF11 e RNF01, RNF03 e RNF04 tela por tela e preencher a tabela da 4.6.
3. Rodar as três suítes e anotar os números finais.
4. Capturar as seis telas, com data, em `figuras/` do repositório do TCC: `cenario1-lista.png`,
   `cenario1-processo.png`, `cenario2-lista.png` (com compatibilidade e motivos),
   `cenario2-candidatura.png`, `cenario3-publicar.png` (erro do prazo vazio), `cenario3-candidatos.png`
   (diálogo "Mover para"). Pelo menos uma na largura de celular (RNF01). Um script Playwright em
   `e2e/capturas.ts` deixa as capturas repetíveis se o seed mudar.

---

## Registro para a 4.6

Preencha a cada rodada (passo 7). Referência anterior, de 2026-11-16: 46 arquivos de unidade com 342
testes aprovados; 37 de integração e 12 de ponta a ponta, não executados.

| Data | Rodada | Unidade (arquivos/testes) | Integração (arquivos/testes) | E2E (arquivos/testes) | Observações |
| --- | --- | --- | --- | --- | --- |
| 2026-11-17 | R0 | 46 / 342 | 37 / 369 | 12 / 101 | Tudo aprovado na primeira execução das três suítes; lint sem erros (1 aviso de `<img>` em `user-menu.tsx`); `tsc` limpo. |
| 2026-11-17 | R1 | 46 / 342 | — | 13 / 108 | +7 testes de ponta a ponta (`acessibilidade-atalhos.spec.ts`, 2 deles de regressão pedidos na revisão de código); integração não muda (só layout). |
| 2026-11-17 | R2 | 48 / 428 | 37 / 369 | 14 / 111 | +86 de unidade (`contrast.test.ts`; `contrast-tokens.test.ts` com 79 pares de cores, ≥ 7:1 no texto e ≥ 3:1 no foco e nas bordas) e +3 de ponta a ponta (`alto-contraste.spec.ts`). |
| 2026-11-17 | R3 | 50 / 435 | 37 / 369 | 16 / 138 | +7 de unidade (resumos da confirmação) e +27 de ponta a ponta: `acessibilidade-axe.spec.ts` (16: oito telas × dois modos de cor), `zoom-200.spec.ts` (8), 2 casos "Voltar não grava nada" e o link http barrado no passo 1; `candidatura`, `publicar`, `painel-projeto` (duplicar até publicar) e `paginas-publicas` passam pelo diálogo. |
| 2026-11-18 | R4 | 51 / 447 | 39 / 388 | 17 / 152 | +12 de unidade (`profile-validation.test.ts` com 9, `next-path.test.ts` com 3), +19 de integração (`profile-service.test.ts` com 16, `profile-migration.test.ts` com 3) e +14 de ponta a ponta (`onboarding.spec.ts`: perfil, onboarding, pular, `next` externo, links preservados, candidatura pré-preenchida, axe e 640 px em `/perfil` e nos 3 passos). |
| 2026-11-18 | R5 | 53 / 465 | 40 / 403 | 18 / 157 | +18 de unidade (`matching-engine.test.ts` com 17: cada termo da fórmula com valores à mão, faixas, motivos, arredondamento; `match-badge.test.tsx` com 1), +15 de integração (`matching.test.ts`: carregador, snapshot, vitrine com selo, ordenação, paginação, busca, página do processo) e +5 de ponta a ponta (`compatibilidade.spec.ts`). |
| 2026-11-18 | R6 | 55 / 480 | 42 / 427 | 19 / 161 | +15 de unidade (`unsubscribe-token.test.ts` com 12, cabeçalhos em `email.test.ts`, `alerts-imports.test.ts` prova que o serviço não puxa `next/headers` nem o Better-Auth, imagem `migrate` com `src/jobs`), +24 de integração (`alerts-service.test.ts` com 15: score 80 × 79, opt-in, exclusões, moderação e janela, conteúdo e cabeçalhos, repetição, concorrência, falha do provedor e os três limites; `unsubscribe-route.test.ts` com 5; `disableEmailAlerts`, índice único e carregador em lote) e +4 de ponta a ponta (`descadastro.spec.ts`). |
| 2026-11-29 | R7 | 56 / 483 | 43 / 435 | 20 / 166 | Antes, a R6 desligada por variável de ambiente (D65): +3 de unidade (`alerts-job.test.ts` com 2, `EMAIL_ALERTS_ENABLED` em `env.test.ts`). R7: +8 de integração (`saved-service.test.ts` com 7: idempotência e concorrência, remover, só o próprio usuário, encerrado/oculto/suspenso/outra instituição, validação, teto de 50 e a ordem do painel; salvar e remover nas actions) e +5 de ponta a ponta (`salvar.spec.ts`: página do processo e painel, card, processo encerrado depois de salvo, recusa visível no card, visitante). |
| 2026-11-29 | R8 | 56 / 485 | 43 / 440 | 20 / 167 | +5 de integração (`seed-demo.test.ts`: os quatro conjuntos de dados, a compatibilidade ≥ 80 da estudante com a IC e o seed reaplicado sem duplicar e voltando as etapas), +2 de unidade e +1 de ponta a ponta para o prazo vazio, que mostrava três mensagens erradas (achado nas capturas). As seis capturas saem de `pnpm capturas` (6 de 6). |

**Observações para o texto** (colisões de atalho, violações do axe registradas, o que ficou de fora):

- R0 (2026-11-17): nenhuma falha antiga; R1–R8 partem de suítes 100% verdes.
- R0 (2026-11-17): `pnpm audit --prod` aponta 2 avisos moderados no `next` 16.4.3 (vazamento entre
  *root params*), corrigidos a partir do 16.4.5, além de avisos em dependências transitivas
  (`picomatch`, alto, sem versão corrigida). Fora do escopo da R0; decidir se a atualização do Next
  entra antes da R1. **Autor (2026-11-17): atualiza as dependências no fim de todas as rodadas.**
- R1 (2026-11-17): o teste das teclas de atalho manda Alt+1/Alt+2 pelo protocolo do Chrome, porque o
  `keyboard.press` do Playwright envia o evento sem o caractere e o Chromium não reconhece a tecla.
  **A conferir à mão:** no Chrome do Linux, Alt+1…8 trocam de aba e devem tomar a tecla antes da
  página (no Firefox é Alt+Shift+1/2, sem colisão). Anotar aqui o resultado para a 4.6.
- R2 (2026-11-17): a razão de contraste do modo é conferida por teste (79 pares de tokens: 69 de texto ≥ 7:1 e 10 de foco e bordas ≥ 3:1),
  não por ferramenta externa. Ficaram de fora a tela de falha geral (`global-error.tsx`, que tem `<html>` próprio) e
  os e-mails. O botão depende de JavaScript; sem ele, o modo ainda chega por `prefers-contrast: more`. Selos com
  fundo suave ficam só com o texto colorido no modo (sem contorno), o que basta para a legibilidade do critério (b).
- R2 (2026-11-17), da revisão de código: o eMAG sugere o alto contraste na barra do topo, junto dos atalhos; no
  rodapé, quem tem baixa visão atravessa a página ainda sem o modo (por teclado, Shift+Tab a partir do início chega
  nele). Pendência: um terceiro link de salto "Alto contraste" que leve ao botão. Avaliar na R3 ou citar na 4.6.
- R3 (2026-11-17): o axe-core (WCAG 2.0/2.1 A e AA) achou uma só violação nas sete páginas, `label-content-name-mismatch`
  (*serious*) no menu da conta: o `aria-label` não continha as iniciais do avatar, que são decorativas. O nome acessível
  não mudou; o `aria-label` virou texto oculto, o que tira o falso positivo (não é uma falha da 2.5.3 corrigida para
  quem usa voz). Sem lista de exceções. O zoom de 200% (640 px de largura) já passava em todas as páginas, sem
  correção. A revisão de código apontou que a vitrine era auditada vazia; agora cada tela só é verificada com a ação
  principal visível. O axe também roda no
  alto contraste e com os diálogos de confirmação abertos. A edição de processo publicado não pede confirmação (não
  publica nada novo). O link de salto para o alto contraste, sugerido na R2, ficou de fora.
- R4 (2026-11-18): o critério (b) já valia antes da rodada (a candidatura pré-preenchia curso, período e link a partir
  do perfil gravado por ela mesma); agora o perfil também nasce no onboarding ou em "Meu perfil", e o teste prova isso.
  Quem se candidatou antes da R4 tinha `email_alerts_enabled = true` sem ter optado; a migration `0010` desligou essas
  linhas (D56). O axe achou `aria-valid-attr-value` (*critical*) no campo de busca de tags, que existia desde a publicação
  mas não era auditado (o bloco de tags fica fechado em `/publicar`): o `aria-controls` do cmdk apontava para uma lista
  que não estava no DOM. Corrigido no próprio `TagCombobox`. Fica a limitação do cmdk de anunciar o campo sempre como
  "expandido". O fluxo do primeiro login pelo Google (`newUserCallbackURL`) só é testado na função que monta os destinos:
  o login de teste não passa pelo OAuth. Ficaram de fora (D58): bio, objetivo de carreira e indicador de completude.
- R5 (2026-11-18): o motor segue a ARCHITECTURE §5 sem mudar pesos e só calcula para quem tem pelo menos uma tag
  no perfil (D59). "Maior compatibilidade" existe só para quem tem perfil e não é o padrão, ao contrário do que o PRD
  previa (D61). A revisão de código achou que o arredondamento em ponto flutuante tirava um ponto em ~0,7% das
  combinações (49,5 virava 49 e a faixa caía de média para baixa); corrigido e coberto por teste. Ficaram de fora: o
  selo na página do projeto, o snapshot no Kanban (só é gravado), e processos além do 500º no modo de ordenação por
  compatibilidade (D61).

- R6 (2026-11-18): disparo por cron de hora em hora na imagem `migrate` (D62), sem cursor: janela de 72 h mais a tabela
  de entregas. A revisão de código achou que o teto de 50 e-mails **por execução** permitia até 1.200 por dia e
  esgotaria a cota de 100 do Resend, derrubando os e-mails de candidatura; virou teto global de 50 em 24 h, com
  prioridade a quem recebeu menos (D63). O token de descadastro deriva do `BETTER_AUTH_SECRET` e não expira (D64);
  o log de acessos do Caddy passou a apagar o `token` da URL. O script foi rodado dentro da imagem `migrate` construída
  localmente. Ficaram de fora: digest, alerta ao editar processo, preferência de frequência e reativar pelo e-mail.
  **Desligados em 2026-11-29 (D65):** o autor não quer enviar alertas no MVP; o código e os testes ficam, atrás da
  variável `EMAIL_ALERTS_ENABLED` (padrão `false`): o script sai sem enviar, a opção some do perfil e o cron não é
  instalado.
- R7 (2026-11-29): o autor reduziu a rodada a **salvar processos** (D66): sem lembretes de prazo por e-mail (os
  alertas estão desligados, D65) e sem o "Já me inscrevi neste edital" (RF05), que segue sem tela. Salvar exige
  processo aberto e público; teto de 50 por pessoa. O critério b do backlog (lembrete antes do encerramento) fica sem
  atender, e o RF14 fica "parcialmente atendido" na 4.6.
  A revisão de código pediu o erro visível no botão do card (antes só o leitor de tela o ouvia), aviso e foco no título
  ao remover no painel e a sessão em cache por requisição (a vitrine passou a consultá-la duas vezes). Também apontou
  que o `revalidatePath` das actions re-renderizaria a página atual e faria sumir o botão do processo encerrado; o
  teste não reproduziu isso, mas a action deixou de revalidar e só a lista do painel chama `router.refresh()`.
- R8 (2026-11-29): o seed de demonstração cobre os três cenários (D67) e as seis capturas saem de `pnpm capturas`, no
  banco de teste; foram copiadas para `figuras/` do repositório do TCC, com a data em `figuras/capturas.txt`. A captura
  do cenário 3 revelou um erro real: com o prazo vazio, o formulário mostrava "Data inválida. Data inválida. O prazo não
  pode ser anterior a hoje.", e o cenário diz que o coordenador "recebe junto ao campo uma mensagem de erro em texto".
  Agora a mensagem é só "Informe o prazo final de inscrição.", com teste de unidade e de ponta a ponta (nenhum teste
  cobria o prazo vazio). A revisão de código apontou que a primeira correção (com `abort` do Zod) escondia os erros dos
  outros campos quando o prazo estava vazio (o do canal de inscrição, por exemplo): refeita sem `abort`, com teste que
  confere as duas mensagens. Também pediu horários escalonados no histórico dos candidatos demo (empatavam e saíam em
  ordem aleatória), a limpeza do que um ensaio deixa nas contas demo e que `capturas.txt` só seja datado quando as seis
  imagens saem. **Divergências com o texto do TCC** (o autor decide): a @tbl-verificacao marca RF13 e RF14
  como atendidos, mas os alertas estão desligados (D65) e não há lembrete de prazo (D66), e o cenário 2 fala em "salva
  um processo com lembrete"; o texto aguarda as figuras `inicial` e `candidatos`, e as capturas usam os nomes deste
  roadmap (`cenario1-lista`, `cenario3-candidatos` etc.).

### Conferência para a 4.6 (R8, 2026-11-29)

Requisitos da @tbl-rf conferidos nas telas do seed de demonstração e pelos testes que os provam.

| Código | Situação no código | Tela | Testes que provam |
| --- | --- | --- | --- |
| RF01 | Atendido | Página inicial sem conta (`cenario1-lista`) | `home.spec.ts`, `processos.spec.ts`, `paginas-publicas.spec.ts` |
| RF02 | Atendido | Filtro "Categoria" e "Bolsa"; categoria e bolsa no card | `processos.spec.ts` (filtro de categoria), `home.spec.ts` |
| RF03 | Atendido | Busca sem acento e com erro de digitação | `processos.spec.ts` ("busca sem acento"), `busca-inteligente.spec.ts` ("pyhton acha python") |
| RF04 | Atendido | Filtros combinados e ordenação (`cenario1-lista`) | `processos.spec.ts` (filtros, ordenação por prazo), `home.spec.ts` |
| RF05 | Atendido | Página do processo (`cenario1-processo`) | `paginas-publicas.spec.ts` (dados, cronograma, requisitos) |
| RF06 | Atendido | Projeto, orientação e contato na página do processo e do projeto | `paginas-publicas.spec.ts` |
| RF07 | Atendido | "Publicar processo" e painel do projeto (`cenario3-publicar`) | `publicar.spec.ts`, `painel-projeto.spec.ts` (encerrar, duplicar, membros) |
| RF08 | Atendido | Abas "Encerram em 7 dias" e "Abrem em breve"; "Incluir encerrados" | `home.spec.ts` (abas), `processos.spec.ts` (encerrados), `paginas-publicas.spec.ts` (abertura futura) |
| RF09 | Atendido | "Denunciar" e fila do `/admin` | `denuncia.spec.ts`, `admin-moderacao.spec.ts` |
| RF10 | Atendido | "Acessar edital" sem conta (`cenario1-processo`) | `paginas-publicas.spec.ts` (clique no edital) |
| RF11 | Atendido | "Candidatar-se", "Minhas candidaturas" (`cenario2-candidatura`), "Candidatos" (`cenario3-candidatos`) | `candidatura.spec.ts`, `kanban.spec.ts`, `entrada.spec.ts` |
| RF12 | Atendido | Perfil; selo e motivos; "Maior compatibilidade" (`cenario2-lista`) | `onboarding.spec.ts`, `compatibilidade.spec.ts`, `matching-engine.test.ts` |
| RF13 | Implementado e **desligado** (D65) | Opção some do perfil sem `EMAIL_ALERTS_ENABLED=true` | `alerts-service.test.ts`, `descadastro.spec.ts`, `alerts-job.test.ts` |
| RF14 | Parcialmente atendido (sem lembrete, D66) | "Salvar processo" e salvos no painel | `salvar.spec.ts`, `saved-service.test.ts` |
| RNF01 | Atendido | `cenario1-lista` na largura de celular | `home.spec.ts`, `kanban.spec.ts` (celular), `zoom-200.spec.ts` (640 px) |
| RNF02 | Atendido | Atalhos, alto contraste, zoom 200%, erro em texto, confirmação | `acessibilidade-atalhos.spec.ts`, `alto-contraste.spec.ts`, `zoom-200.spec.ts`, `publicar.spec.ts` (prazo vazio, link http), `acessibilidade-axe.spec.ts` |
| RNF03 | Atendido | Consulta sem conta; formulário em blocos; mensagens claras (`cenario3-publicar`) | `publicar.spec.ts`, `paginas-publicas.spec.ts` |
| RNF04 | Atendido | Papéis no painel do projeto; candidaturas só para a equipe e o estudante | `painel-projeto.spec.ts` (REVIEWER, projeto alheio 404), `kanban.spec.ts` (não membro 404), testes de integração dos guards |
