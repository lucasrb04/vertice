import { closeDb } from "@/db";
import { sendOpportunityAlerts } from "@/lib/alerts/service";

// Cron do usuário `deploy` na VM, de hora em hora, na imagem migrate (D62; docs/DEPLOY.md §10). Loga só contagens.
sendOpportunityAlerts()
  .then((r) => {
    console.log(
      `[alertas] candidatos=${r.candidates} emails=${r.emails} processos=${r.opportunities} falhas=${r.failed}`,
    );
  })
  .catch((err: unknown) => {
    // O erro do Drizzle traz os parâmetros da consulta (ids e e-mails): só o tipo e o código (ex.: SQLSTATE,
    // ECONNREFUSED), que bastam para o diagnóstico e não carregam dados pessoais.
    const cause = (err as { cause?: { code?: unknown } })?.cause;
    const code = (err as { code?: unknown })?.code ?? cause?.code;
    console.error("[alertas] execução falhou", err instanceof Error ? err.name : typeof err, code ?? "");
    process.exitCode = 1;
  })
  .finally(() => closeDb());
