# Motor de compatibilidade (R5, V5, RF12 parte 2)

Rodada R5 de `docs/plans/2026-11-17-roadmap-requisitos-tcc.md`. O autor dispensou as perguntas e
aceitou as recomendações do roadmap (2026-11-18). Onde o roadmap não recomendava, a escolha está
marcada como **(escolha da rodada)**.

## Intenção

Para quem tem perfil (R4), cada processo aberto mostra "NN% compatível" com até três motivos, calculados
por **regras explícitas, sem IA** (ARCHITECTURE §5, D7–D13). A vitrine ganha a ordenação "Maior
compatibilidade" e a candidatura grava o percentual em `applications.match_score_snapshot`. Visitante e
quem não tem perfil seguem como hoje (D40).

## Decisões

1. **Motor** em `src/lib/matching/engine.ts`: `calculateOpportunityMatch(student, opportunity): MatchResult`,
   função pura e determinística, exatamente a fórmula da ARCHITECTURE §5.1:
   - `A = round(Φ · (0.35·S_tema + 0.45·S_hab + 0.20·S_ctx) · 100)`, limitado a [0, 100];
   - `S_tema = 0.7·|I∩T|/max(|T|,1) + 0.3·|I∩T|/max(|I∪T|,1)`, com `I` = interesses ∪ "já sei" ∪ "quero
     aprender" e `T` = temas (`THEME`);
   - `S_hab = (0.25·S_learn + 0.20·S_tech)/0.45`; sem `DESIRED_SKILL`, `S_hab = S_learn`;
     `S_learn = |L∩D|/max(|D|,1)`; `S_tech = Σρ(t)/max(|R|,1)`, ρ = 0.7 / 0.9 / 1.0 pelos níveis 1 / 2 / 3;
   - `S_ctx = 0.5·cat + 0.5·bolsa`; cat = 1.0 se a categoria do projeto está nas preferidas, senão 0.5;
     bolsa = 0.25 se o aluno prefere bolsa e a vaga é só `VOLUNTARY`, senão 1.0;
   - Φ = 1.0 se a vaga é aberta a todos ou inclui o curso; 0.45 se restringe e o curso não está na lista;
   - faixas: HIGH ≥ 80, MEDIUM ≥ 50, LOW < 50 (D12).
   Tags se comparam pelo id (aliases já apontam para a tag canônica).
2. **Aluno sem curso e vaga restrita** **(escolha da rodada)**: Φ = 1.0 (não dá para afirmar que é
   inelegível) e um aviso pedindo o curso no perfil.
3. **Motivos** **(escolha da rodada)**, no máximo 3, primeiro os avisos e depois os positivos, nesta ordem:
   - `WARNING` "Voltado a outros cursos; confira no edital se o seu é aceito." (Φ = 0.45);
   - `WARNING` "Aberto só a alguns cursos. Informe o seu no perfil para conferir." (sem curso, vaga restrita);
   - `WARNING` "Vaga voluntária (você prefere bolsa remunerada).";
   - `POSITIVE` "Desenvolve X e Y, que você quer aprender." (L∩D);
   - `POSITIVE` "Pede X, que você já sabe." (K∩R);
   - `POSITIVE` "Combina com o que você marcou: X." (I∩T);
   - `POSITIVE` "Tem bolsa remunerada, como você prefere." (prefere bolsa e a vaga é `PAID`/`BOTH`);
   - `POSITIVE` "É de Extensão, um tipo de projeto que você procura." (categoria preferida).
   Nomes em ordem alfabética (pt-BR): um → "X"; dois → "X e Y"; três ou mais → "X, Y e mais N".
4. **Quem tem perfil** **(escolha da rodada)**: pelo menos uma tag em interesses, "já sei" ou "quero
   aprender". Sem isso o score sairia de categoria e bolsa (≈ 15%) e não diria nada. Sem perfil: sem
   selo, sem a opção de ordenar e, na página do processo, o convite "Monte seu perfil para ver a
   compatibilidade" com link para `/perfil`.
5. **Selo** **(escolha da rodada, cores da D51 no lugar da D25)**: pílula "NN% compatível" com ícone
   `Target`; HIGH em `money-soft`/`money-ink` (verde de sucesso), MEDIUM em `fact`/`ink`, LOW em
   `fact`/`ink-2`. Sem token novo (o alto contraste já cobre esses). Aparece só em processos abertos.
   No card, abaixo das tags, com os motivos em lista curta (ícone de check ou de alerta); na página do
   processo, um cartão "Compatibilidade com seu perfil" na coluna da inscrição.
6. **Ordenação "Maior compatibilidade"** (`sort=match`): só aparece no select para quem tem perfil; com
   `sort=match` e sem perfil, vale o padrão. Com termo de busca, substitui a relevância (a busca continua
   filtrando); a relevância segue como padrão. O score é calculado em memória (D13): a consulta traz os
   ids que passam pelos filtros (abertos primeiro, depois os mais recentes), até **500**
   **(escolha da rodada; a escala é de centenas)**, calcula, ordena por aberto, score e recência, e só
   então pagina. Processos além do 500º não entram na ordenação (ficam fora da lista nesse modo).
7. **Snapshot** na candidatura: calculado na mesma transação, depois do upsert do perfil (vale o curso
   que acabou de ser informado). Sem perfil (sem tags), continua `null` (D45).
8. **Carregador** `src/lib/matching/load.ts`: monta as entradas do motor a partir do banco (perfil e tags
   do aluno; categoria, bolsa, cursos e tags das vagas), em lote por ids.

## Critérios de aceitação (do backlog)

a) com perfil preenchido, os cards mostram percentual e motivos coerentes com o perfil;
b) a ordenação por compatibilidade aparece só para quem tem perfil;
c) curso não elegível reduz o percentual e gera aviso (D9);
d) a candidatura grava o snapshot.

## Testes

- **Unidade** `tests/unit/matching-engine.test.ts`, com valores calculados à mão: cada termo da fórmula;
  vaga sem `DESIRED_SKILL` (peso todo em `S_learn`); ρ por nível; Φ = 0.45 com `WARNING` (c); sem curso
  e vaga restrita; bolsa 0.25; limites (100 com tudo casando; nunca abaixo de 0); faixas 80/50 nas
  bordas; no máximo 3 motivos, avisos primeiro; formatação dos nomes; determinismo (ordem das tags não
  muda nada); `hasMatchProfile`.
- **Integração** `tests/integration/matching.test.ts`: carregador (sem tags → `null`; tags por relação;
  vagas em lote); ordenação da vitrine com perfil (ordem por score, abertos primeiro, paginação depois de
  ordenar, busca + `match`), sem perfil (`sort=match` cai no padrão), selo só em abertos;
  snapshot gravado com perfil e `null` sem perfil (d).
- **E2E** `e2e/compatibilidade.spec.ts`: com perfil, o card mostra "NN% compatível" e um motivo do perfil
  (a) e a opção "Maior compatibilidade" existe e ordena (b); com curso fora da lista, o aviso aparece (c);
  sem perfil e visitante, sem selo e sem a opção (b); página do processo com o cartão e com o convite;
  axe e 640 px na vitrine com selos.
