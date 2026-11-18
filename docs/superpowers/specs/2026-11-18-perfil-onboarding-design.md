# Perfil do estudante e onboarding (R4, V4, RF12 parte 1)

Rodada R4 de `docs/plans/2026-11-17-roadmap-requisitos-tcc.md`. O autor dispensou as perguntas e
aceitou as recomendações do roadmap (2026-11-18).

## Intenção

O estudante registra curso, interesses e o que já sabe e quer aprender, e edita isso depois. É a
entrada do motor de compatibilidade (R5) e dos alertas (R6); nesta rodada o perfil já serve para
pré-preencher a candidatura. Ninguém fora do próprio estudante vê o perfil numa rota pública.

## Decisões

1. **Consentimento dos alertas (LGPD, RF13).** Migration que muda o default de
   `student_profiles.email_alerts_enabled` para `false` **e** faz
   `UPDATE student_profiles SET email_alerts_enabled = false` nas linhas existentes: quem se
   candidatou ganhou uma linha com `true` sem ter optado (`applyToOpportunity` faz upsert do perfil).
   O onboarding e o perfil perguntam com uma caixa desmarcada. Nada é enviado até a R6.
2. **Rotas.** `src/app/(student)/onboarding/page.tsx` (3 passos, pulável) e
   `src/app/(student)/perfil/page.tsx` (edição). As duas exigem sessão (`requireAuthPage`, com `next`).
3. **Quando o onboarding aparece.** No primeiro login, pelo `newUserCallbackURL` do Better-Auth:
   `signIn.social` manda o usuário novo para `/onboarding?next=<destino>` (o destino passa por
   `safeNextPath`). Quem já tinha conta vê, no `/painel`, um cartão "Monte seu perfil" enquanto
   `onboarding_completed = false`. Não há redirecionamento forçado no `/painel` (quem só publica
   processos não é obrigado a passar pelo onboarding).
4. **Pular.** "Pular por enquanto" grava `onboarding_completed = true` sem mexer nos dados (upsert da
   linha, se faltar) e segue para o `next`. O cartão do painel some; "Meu perfil" no menu da conta
   continua lá. Concluir também grava `onboarding_completed = true`.
5. **Escopo do perfil** (recomendação do roadmap): só o que o RF12 e o motor (R5) pedem, mais o que a
   candidatura já pede:
   - passo 1, contexto acadêmico: curso, período (1–12), categorias de projeto que procura
     (`preferred_categories`, as do `project_category`);
   - passo 2, interesses e bolsa: tags de interesse (`INTEREST`, até 10, com sugestões das tags
     `AREA` verificadas) e preferência por bolsa (`prefers_paid_scholarship`: "Indiferente" ou
     "Priorizo bolsa remunerada");
   - passo 3, "Já sei" × "Quero aprender": `KNOWN_SKILL` (até 10, cada uma com nível 1 Básico,
     2 Intermediário, 3 Avançado) e `WANT_TO_LEARN` (até 10), mais a caixa dos alertas.
   - `/perfil` mostra tudo isso numa página só, mais os quatro links (GitHub, LinkedIn, Lattes,
     portfólio, só `https://`), que a candidatura já grava.
   Ficam de fora (trabalho futuro na 4.6): bio, objetivo de carreira, indicador de completude.
6. **Tudo opcional no perfil.** Perfil parcial é válido; a candidatura continua exigindo curso e
   período no próprio formulário.
7. **Tags.** As listas usam o `TagCombobox` existente; tag nova digitada é criada como na publicação
   (mesmo limite de criação por hora). A resolução de `TagRef` (id da instituição, slug, alias, criação)
   sai de `syncOpportunityTags` para uma função compartilhada. Tags do perfil **não** mexem em
   `usage_count` (que mede uso em processos e ordena a busca de tags). A mesma tag pode estar em
   "Já sei" e em "Quero aprender" (ex.: Python básico que quer aprofundar); dentro de uma lista, não
   se repete.
8. **Gravação.** `saveProfile(user, input)` valida com Zod, confere que o curso é da instituição e, numa
   transação, faz upsert de `student_profiles` e troca as linhas de `student_tags` do usuário. Só grava
   o perfil do próprio usuário da sessão (o id nunca vem do cliente).
9. **Candidatura.** Continua pré-preenchida pelo perfil (curso, período, link) e continua atualizando o
   perfil ao enviar (comportamento atual), já que o estudante vê os dados.
10. **Fora do índice e do público.** As duas páginas não aparecem em rota pública; recebem
    `robots: noindex`, como as demais áreas logadas.

## Critérios de aceitação (do backlog)

a) o estudante registra curso, interesses e as duas listas de habilidades e as edita depois;
b) a candidatura aproveita o perfil;
c) o perfil não aparece em rota pública (RNF04).

## Testes

- **Unidade** `tests/unit/profile-validation.test.ts`: schema do perfil (vazio é válido, período fora de
  1–12, nível fora de 1–3, mais de 10 tags, categoria inválida, link http recusado, repetição na mesma
  lista recusada).
- **Integração** `tests/integration/profile-service.test.ts`: grava e relê; edita trocando as listas
  (tag sai de uma lista e entra na outra); cria tag nova; curso de outra instituição recusado; tag de outra
  instituição recusada; um usuário não altera o perfil de outro (cada um só vê o próprio); pular marca
  `onboarding_completed` sem apagar dados; `usage_count` não muda (a).
- **Integração** `tests/integration/profile-migration.test.ts`: linha com `email_alerts_enabled = true`
  passa a `false` ao reaplicar o SQL da migration, e linha nova nasce com `false`; a candidatura cria o
  perfil com alertas desligados (decisão 1).
- **E2E** `e2e/onboarding.spec.ts`: fazer o onboarding nos 3 passos e ver os dados em `/perfil` (a);
  pular e chegar ao `next`, sem o cartão no painel; editar depois em `/perfil` (a); candidatura vem com
  curso e período do perfil (b); `/perfil` e `/onboarding` sem sessão levam ao login (c); axe sem
  violações nas duas páginas e sem rolagem horizontal a 640 px (RNF02).
- **Unidade** do botão de login: `newUserCallbackURL` aponta para `/onboarding?next=…`.
