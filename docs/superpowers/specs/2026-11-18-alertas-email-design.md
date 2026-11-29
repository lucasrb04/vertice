# R6 — Alertas por e-mail de novas oportunidades compatíveis (RF13)

**Data:** 2026-11-18 · **Rodada:** R6 do `docs/plans/2026-11-17-roadmap-requisitos-tcc.md` · **Backlog:** V6

> **Desligado em 2026-11-29 (D65):** o que esta spec descreve está implementado, mas só funciona com `EMAIL_ALERTS_ENABLED=true` (padrão `false`): sem ela o script sai sem enviar e a opção some do perfil.

## 1. Objetivo

Quem marcou "Quero receber por e-mail processos novos compatíveis com meu perfil" (R4, D56) recebe um e-mail
quando um processo novo tem compatibilidade ≥ 80 (faixa alta, D12) com o seu perfil, com os motivos do motor (R5).
O e-mail traz o descadastro em um clique (RFC 8058) e um link que desliga os alertas sem login.

## 2. Decisões (recomendações do roadmap aceitas; D62–D64)

1. **Disparo (D62).** Script agendado, `src/jobs/send-alerts.ts` (`pnpm jobs:alerts`), rodado de hora em hora pelo
   cron do usuário `deploy` na imagem `migrate` (que já traz `tsx`, D47). O mesmo mecanismo serve aos lembretes da R7.
   Em vez de um cursor "desde a última execução", o script olha uma **janela de 72 h** (`opportunities.created_at`;
   não há rascunho, criar é publicar) e a tabela de entregas impede repetição. Assim uma execução perdida, um cron
   parado por algumas horas ou um perfil completado depois da publicação não perdem alertas, e não há estado extra.
2. **Deduplicação (D63).** Tabela `opportunity_alert_deliveries (id, user_id, opportunity_id, sent_at)`, com índice
   único `(user_id, opportunity_id)`. O script **reserva** (`INSERT … ON CONFLICT DO NOTHING RETURNING`) antes de
   enviar e só envia o que conseguiu reservar: duas execuções simultâneas não duplicam. Se o provedor recusar, a
   reserva é apagada e o processo volta a ser candidato na execução seguinte (ainda dentro da janela).
3. **Limites (D63).** Um e-mail por pessoa por execução, com **até 5 processos** (os de maior score; o resto espera a
   próxima hora). No máximo **10 processos alertados por pessoa em 24 h** e **50 e-mails de alerta em 24 h no total**
   (o plano gratuito do Resend aceita 100 por dia; a outra metade fica para os transacionais). Quando o teto aperta,
   quem recebeu menos alertas nas últimas 24 h vem antes. Envio em sequência, que já repete uma vez em
   `rate_limit_exceeded` (`sendEmail`).
4. **Descadastro (D64).** Token `base64url(userId).base64url(HMAC-SHA256)` sobre `"unsubscribe:v1:" + userId`, com
   chave derivada por HKDF do `BETTER_AUTH_SECRET` (rótulo `vertice-unsubscribe-v1`). **Sem segredo novo**: o
   `deploy.sh` não se atualiza sozinho e a lista de chaves do `.env` é fechada; a derivação separa o uso da chave.
   **Não expira**: o link de um e-mail antigo continua desligando os alertas (o token só desliga, nunca liga nem
   lê nada). Trocar o `BETTER_AUTH_SECRET` invalida os links antigos (aceito).
   - `GET /descadastro?token=…` — página pública com o botão "Desligar alertas" (Server Action). O GET não desliga
     nada: antivírus de e-mail que abrem os links não descadastram ninguém.
   - `POST /api/descadastro?token=…` — o one-click do RFC 8058, chamado pelo cliente de e-mail (Gmail, Outlook) a
     partir dos cabeçalhos `List-Unsubscribe` e `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. Responde 200
     com token válido e 400 sem ele. `GET` nessa rota redireciona para a página.
   - Token inválido ou adulterado: mensagem "Este link de descadastro não é válido." e link para "Meu perfil".

## 3. Quem recebe e o quê

Processo candidato: aberto (`openOpportunitySql`), público (`publicOpportunitySql`, sem moderação), criado nas
últimas 72 h. Destinatário: `email_alerts_enabled = true`, não banido, da mesma instituição, com perfil utilizável
(ao menos uma tag, D59), **não membro** do projeto do processo e **sem candidatura** nele. Score ≥ 80 e sem entrega
anterior para o par.

E-mail (`src/lib/email/templates/new-opportunity-alert.tsx`, mesma moldura `EmailLayout`):
- Assunto: `Novo processo compatível: <título>`; com mais de um, `<N> processos novos compatíveis com seu perfil`.
- Para cada processo: título (link para `/processo/<slug>`), projeto, `NN% compatível`, prazo e até 3 motivos.
- Rodapé: por que recebe, "Ajustar meu perfil" (`/perfil`) e "Desligar estes alertas" (`/descadastro?token=`).

`sendEmail` ganha `headers` opcional (o Resend aceita `headers`). A dica da caixa no perfil passa a dizer
"Você pode desligar quando quiser, aqui no perfil ou pelo link no próprio e-mail."

## 4. Arquitetura

| Arquivo | Papel |
| --- | --- |
| `src/db/schema/alerts.ts` + migration `0011` | tabela `opportunity_alert_deliveries` |
| `src/lib/email/unsubscribe-token.ts` | `createUnsubscribeToken(userId)`, `verifyUnsubscribeToken(token) → userId \| null` |
| `src/lib/email/send.ts` | `headers?: Record<string, string>` em `EmailInput` |
| `src/lib/matching/inputs.ts` | carregadores sem sessão (`loadMatchStudent`, `loadMatchStudents`, `loadMatchOpportunities`), para o script não importar `next/headers` nem o Better-Auth; `load.ts` reexporta |
| `src/lib/alerts/service.ts` | `sendOpportunityAlerts({ now, send }) → { candidates, emails, opportunities, failed }` |
| `src/lib/profile/service.ts` | `disableEmailAlerts(userId)` |
| `src/jobs/send-alerts.ts` | entrada do cron; loga só contagens |
| `src/app/(public)/descadastro/` | página + Server Action |
| `src/app/api/descadastro/route.ts` | POST one-click e GET que redireciona |
| `Dockerfile` | `COPY src/jobs` na imagem `migrate` |
| `docs/DEPLOY.md` | linha do cron e como rodar à mão |

Linha do cron (instalada à mão, como a do backup):

```
7 * * * * cd /opt/vertice && IMAGE_TAG=$(cat RELEASE) flock -n /tmp/vertice-alerts.lock docker compose -f compose.prod.yml --env-file .env -p vertice run --rm migrate jobs:alerts >> backups/jobs.log 2>&1
```

## 5. Critérios de aceitação e testes

| Critério | Teste |
| --- | --- |
| a) quem optou e tem score ≥ 80 recebe; quem não optou não recebe | integração `alerts-service.test.ts`: opt-in × sem opt-in com o mesmo perfil; score 80 recebe e 79 não (mesmo processo, perfis que diferem por uma tag); banido, membro do projeto, candidato e outra instituição não recebem; processo oculto pela moderação, encerrado ou criado há mais de 72 h não alerta; e-mail traz motivos, link e cabeçalhos |
| b) o link de descadastro desliga os alertas sem login | unidade `unsubscribe-token.test.ts` (válido, adulterado, de outro usuário, malformado); integração da rota POST (200 desliga, 400 não mexe) e de `disableEmailAlerts`; e2e `descadastro.spec.ts` sem sessão (GET não desliga; botão desliga; token inválido mostra o erro; axe) |
| c) o mesmo processo não gera alerta duplicado | integração: segunda execução não reenvia; falha do provedor libera a reserva e a execução seguinte envia; limites de 5 por e-mail, 10 por pessoa por dia e 50 e-mails por dia no total |

## 6. Fora do escopo

Digest diário ou semanal; alerta ao editar um processo (só criação); preferências de frequência; reativar pelo
e-mail (reativa-se em "Meu perfil"); métricas de abertura/clique; cópia dos logs do cron para fora da VM.
