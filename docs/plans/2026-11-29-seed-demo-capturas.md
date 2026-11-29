# Plano: seed de demonstração e capturas (R8)

Spec: `docs/superpowers/specs/2026-11-29-seed-demo-capturas-design.md`.

1. **Teste que falha** em `tests/integration/seed-demo.test.ts`: os dados (a)–(d), a compatibilidade alta de (c)
   com (b) e a idempotência estendida (etapa alterada volta à inicial).
2. **Seed:** em `src/db/seed-demo.ts`, os dois projetos, os três processos (com `internalSelectionEnabled` e
   `customQuestion` em (d)) e uma função `seedDemoPeople` na mesma transação: usuários, perfis, tags do perfil,
   candidaturas (`on conflict` no par, regravando etapa e resposta), histórico (apaga e recria) e o salvo.
   Exporta `DEMO_STUDENT_EMAIL`.
3. **Capturas:** `playwright.capturas.config.ts` (mesmo servidor do E2E, `testMatch: capturas.ts`, `globalSetup`
   que roda `e2e/prepare-db.ts` e depois o seed de demonstração), `e2e/capturas.ts` com as seis telas e o script
   `pnpm capturas`; `capturas/` no `.gitignore`.
4. **Docs:** D67, PRD/DEPLOY só se o comportamento mudar (não muda), `docs/ARCHITECTURE.md` se citar o seed,
   roadmap (tabela, registro, conferência RF01–RF11 e RNF01/03/04 para a 4.6).
5. **Verificação:** lint, tsc, as três suítes; rodar `pnpm capturas` com `CAPTURAS_DIR` apontando para
   `~/projetos/tcc-texto/figuras` e conferir as imagens.
