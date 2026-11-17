# axe-core, zoom de 200% e confirmação antes do envio (R3, V3, RNF02)

Rodada R3 de `docs/plans/2026-11-17-roadmap-requisitos-tcc.md`. O autor dispensou as perguntas e
aceitou as recomendações do roadmap (2026-11-17).

## Intenção

Fechar o RNF02: as páginas principais passam numa verificação automática de acessibilidade, funcionam
com zoom de 200% sem rolagem horizontal, e quem se candidata ou publica vê o que vai ser gravado antes
de gravar.

## Decisões

1. **Confirmação por diálogo com resumo** (padrão da D48), na candidatura e na publicação de processo
   (wizard de `/publicar`, "Novo processo" e "Duplicar"). A edição de um processo já publicado não pede
   confirmação: não publica nada novo.
2. **O diálogo só aparece com dados válidos.** O formulário confere o schema Zod no navegador (os
   mesmos `applySchema` e `makeOpportunitySchema` do servidor, que só dependem do Zod). Com erro, o envio
   segue direto e o servidor devolve os erros como hoje (nada é gravado); assim, quem errou um campo
   não confirma algo que vai ser recusado. Recusa que só o servidor detecta (ex.: pergunta criada
   depois) fecha o diálogo e mostra o erro no formulário.
3. **Resumo:** candidatura → processo, curso, período, link de perfil e resposta; publicação → projeto
   (no wizard), título, prazo, abertura (se houver), forma de inscrição, modalidade/bolsa, vagas e cursos.
   Funções puras em `src/lib/applications/apply-summary.ts` e `src/lib/opportunities/publish-summary.ts`,
   reaproveitando `formatDay`, `applicationRouteLabel` e `cardScholarshipLabel`.
4. **Diálogo:** `AlertDialog` com foco inicial em "Voltar" (dois Enter não enviam, como na D48),
   confirmação "Confirmar e enviar" / "Confirmar e publicar", que fica "Enviando…" até a navegação.
   Componente `src/components/projects/confirm-submit-dialog.tsx`.
5. **axe-core:** `@axe-core/playwright` (dev) e `expectNoAxeViolations(page)` em `e2e/helpers.ts`, com
   as regras WCAG 2.0/2.1 A e AA. Violações `serious`/`critical` são corrigidas; as demais, se não
   couberem, entram numa lista de exceções no próprio teste, com motivo.
6. **Zoom:** viewport de 640 × 800 (1280 px com zoom de 200%) e `scrollWidth <= clientWidth` no
   `<html>`.

Páginas das verificações (as sete do backlog): página inicial com filtros, processo, `/publicar`,
candidatar, "Minhas candidaturas", "Candidatos" (Kanban) e `/painel`.

## Critérios de aceitação

a) nenhuma página principal perde conteúdo ou função a 200% (sem rolagem horizontal no corpo);
b) candidatura e publicação pedem confirmação antes de gravar;
c) a verificação do axe-core roda nessas páginas; violações encontradas são corrigidas ou registradas.

## Testes

- **Unidade:** `apply-summary.test.ts` e `publish-summary.test.ts` (rótulos de cada linha, link e
  resposta vazios, bolsa, cursos todos ou listados, abertura opcional).
- **E2E** `e2e/acessibilidade-axe.spec.ts`: as sete páginas, sem violação fora das exceções (c).
- **E2E** `e2e/zoom-200.spec.ts`: as sete páginas a 640 px sem rolagem horizontal, com a ação
  principal visível (a).
- **E2E** `candidatura.spec.ts` e `publicar.spec.ts` (e os que publicam): passam pelo diálogo; casos
  "Voltar não grava nada" (candidatura e publicação) e "erro de campo não abre o diálogo" (b).
