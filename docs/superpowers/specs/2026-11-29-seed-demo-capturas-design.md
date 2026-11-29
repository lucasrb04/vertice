# R8 — Seed de demonstração e capturas para a 4.6

**Data:** 2026-11-29 · **Rodada:** R8 do `docs/plans/2026-11-17-roadmap-requisitos-tcc.md` · **Backlog:** V8

## 1. Objetivo e escopo

Deixar a instância de demonstração (`pnpm db:seed:demo`) com dados para os três cenários da 3.5 e tirar as seis
capturas da 4.6 de forma repetível. Sem funcionalidade nova no produto.

## 2. Decisões (D67)

- **Dados novos no `seed-demo`** (slugs `demo-…`, idempotente como o resto):
  - (a) projeto de extensão ativo "Demo Física na Escola" com o processo "Demo Monitor de experimentos de Física":
    voluntário, sem período mínimo, aberto a Física, Matemática e Química, prazo em 25 dias, edital externo;
  - (b) projeto de IC "Demo Grupo de Física de Materiais" com "Demo Iniciação científica em física de materiais":
    bolsa, Física e Engenharia de Materiais, a partir do 2º período, prazo em **4 dias** (aba "Encerram em 7 dias"),
    temas e habilidades que casam com o perfil de (c);
  - (c) estudante `demo.estudante@unifei.edu.br` ("Demo Estudante"): Física, 3º período, prefere bolsa, IC e
    extensão; interesse "Física Aplicada", sabe Python e MATLAB, quer aprender "Redação Científica"; onboarding
    concluído e alertas desligados. Uma candidatura enviada em (d) e (b) salvo;
  - (d) no projeto de (a), "Demo Monitor de divulgação científica" com seleção pela plataforma (sem edital externo) e
    pergunta para os candidatos; quatro candidatos fictícios (`demo.candidato.N@unifei.edu.br`, com curso e
    período) em etapas diferentes: Inscrito, Em análise, Entrevista e Recusado (com a mensagem enviada). A
    estudante de (c) fica em Inscrito.
- **Reaplicar o seed volta ao estado inicial:** perfil, tags do perfil, etapa e resposta das candidaturas e o
  histórico delas são regravados. Nada duplica.
- **Quem entra nas contas de demonstração:** elas não têm conta Google; só entram pelo login de teste (D33), que não
  existe em produção. É o que o script de capturas usa.
- **Capturas:** `e2e/capturas.ts` com configuração própria (`playwright.capturas.config.ts`, `pnpm capturas`), fora da
  suíte E2E. Usa o banco de teste (5433), que zera e semeia com `db:seed` + `db:seed:demo`, e grava em
  `CAPTURAS_DIR` (padrão `capturas/`, ignorado pelo git). As seis telas:
  1. `cenario1-lista.png`: `/?course=FIS&category=EXTENSION`, **largura de celular** (RNF01);
  2. `cenario1-processo.png`: página do processo de (a);
  3. `cenario2-lista.png`: lista com "Maior compatibilidade", logada como (c), com selo e motivos;
  4. `cenario2-candidatura.png`: "Minhas candidaturas" de (c);
  5. `cenario3-publicar.png`: novo processo no projeto de (a) (dono demo, que já tem projetos e por isso não passa
     pelo passo do projeto) com o erro do prazo vazio;
  6. `cenario3-candidatos.png`: "Candidatos" de (d) com o diálogo "Mover para" aberto.
  A data de cada execução vai para `capturas.txt` no mesmo diretório.

## 3. Critérios de aceitação

a) os quatro conjuntos de dados existem depois do seed e aparecem nas telas dos cenários;
b) rodar o seed duas vezes não duplica nada e devolve as candidaturas às etapas iniciais;
c) as seis capturas saem de um comando só, pelo menos uma na largura de celular.

## 4. Testes que provam

- **Integração (`seed-demo.test.ts`):** (a) aparece na busca com `course=FIS` e `EXTENSION`, voluntário e sem
  período mínimo; (b) encerra em até 7 dias, tem bolsa e aceita Física, e o motor dá compatibilidade alta (≥ 80) para
  (c); (c) tem perfil, uma candidatura e (b) salvo; (d) tem seleção pela plataforma e candidatos em quatro etapas
  diferentes mais a estudante; idempotência estendida a usuários, perfis, tags do perfil, candidaturas, histórico e
  salvos, com uma etapa alterada voltando à inicial.
- **Capturas:** o próprio script falha se uma tela não mostrar o que deve (`expect` antes de cada captura).

## 5. Achado durante as capturas

Com o prazo vazio, o formulário mostrava "Data inválida. Data inválida. O prazo não pode ser anterior a hoje.": o
formato e o calendário repetiam o erro e a comparação com hoje rodava sobre o texto vazio. Agora mostra só "Informe o
prazo final de inscrição." (o formato aborta antes do calendário e a comparação só roda com data válida). Provas:
`validation-opportunity.test.ts` (vazio, dia inexistente e formato errado, uma mensagem cada) e o E2E "prazo vazio" em
`publicar.spec.ts`. O cenário 3 da 3.5 depende dessa mensagem.
