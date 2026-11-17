# Plano: axe-core, zoom de 200% e confirmação (R3)

> **Para agentes:** executar com `superpowers:executing-plans`, em TDD. Spec:
> `docs/superpowers/specs/2026-11-17-axe-zoom-confirmacao-design.md`.

## Tarefa 1. axe-core

1. `pnpm add -D @axe-core/playwright`; `expectNoAxeViolations(page, { exceptions })` em `e2e/helpers.ts`.
2. Escrever `e2e/acessibilidade-axe.spec.ts` com as sete páginas e ver falhar (ou passar) com a lista
   real de violações.
3. Corrigir `serious`/`critical`; registrar o resto como exceção com motivo. Ver passar.

## Tarefa 2. Zoom de 200%

1. Escrever `e2e/zoom-200.spec.ts` (640 × 800, sete páginas, `scrollWidth <= clientWidth`, ação
   principal visível) e ver o resultado.
2. Corrigir as quebras. Ver passar.

## Tarefa 3. Confirmação antes do envio

1. Testes de unidade dos resumos (`apply-summary`, `publish-summary`) → ver falhar → implementar.
2. Ajustar `candidatura.spec.ts`/`publicar.spec.ts` (e os demais que publicam) para o diálogo, com os
   casos "Voltar não grava nada" e "erro de campo não abre o diálogo" → ver falhar.
3. `ConfirmSubmitDialog`; `ApplyForm` e `OpportunityForm` (modos `create`/`duplicate`) conferem o
   schema e abrem o diálogo; o wizard passa a linha "Projeto". Ver passar.

## Tarefa 4. Docs e verificação

`DECISIONS.md` (D54 confirmação; D55 axe-core como dependência e exceções), `PRD.md` (RNF02),
`DESIGN_SYSTEM.md` (diálogo de confirmação), roadmap. Rodar
`pnpm lint && pnpm tsc --noEmit && pnpm test:unit && pnpm test:integration && pnpm test:e2e`.
