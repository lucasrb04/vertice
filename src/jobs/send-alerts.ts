import { closeDb } from "@/db";
import { ALERTS_ENABLED, sendOpportunityAlerts } from "@/lib/alerts/service";

async function run(): Promise<void> {
  if (!ALERTS_ENABLED) {
    console.log("[alertas] desligados (D65); nada a enviar");
    return;
  }
  const r = await sendOpportunityAlerts();
  console.log(
    `[alertas] candidatos=${r.candidates} emails=${r.emails} processos=${r.opportunities} falhas=${r.failed}`,
  );
}

// Cron do usuário `deploy` na VM, de hora em hora, na imagem migrate (D62; docs/DEPLOY.md §10). Loga só contagens.
run()
  .catch((err: unknown) => {
    // O erro do Drizzle traz os parâmetros da consulta (ids e e-mails): só o tipo e o código (ex.: SQLSTATE,
    // ECONNREFUSED), que bastam para o diagnóstico e não carregam dados pessoais.
    const cause = (err as { cause?: { code?: unknown } })?.cause;
    const code = (err as { code?: unknown })?.code ?? cause?.code;
    console.error("[alertas] execução falhou", err instanceof Error ? err.name : typeof err, code ?? "");
    process.exitCode = 1;
  })
  .finally(() => closeDb());
