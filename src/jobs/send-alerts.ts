import { closeDb } from "@/db";
import { sendOpportunityAlerts } from "@/lib/alerts/service";

// Cron do usuário `deploy` na VM, de hora em hora, na imagem migrate (D62; docs/DEPLOY.md §10). Loga só contagens.
sendOpportunityAlerts()
  .then((r) => {
    console.log(
      `[alertas] candidatos=${r.candidates} emails=${r.emails} processos=${r.opportunities} falhas=${r.failed}`,
    );
  })
  .catch(() => {
    // O erro do Drizzle traz os parâmetros da consulta (ids e e-mails): só o aviso.
    console.error("[alertas] execução falhou");
    process.exitCode = 1;
  })
  .finally(() => closeDb());
