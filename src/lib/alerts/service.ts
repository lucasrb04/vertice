import { and, asc, count, eq, gt, inArray, sql } from "drizzle-orm";
import { createElement } from "react";
import { db } from "@/db";
import {
  applications,
  opportunities,
  opportunityAlertDeliveries,
  projectMembers,
  projects,
  studentProfiles,
  users,
} from "@/db/schema";
import { getEnv } from "@/env";
import { sendEmail } from "@/lib/email/send";
import { type AlertItem, NewOpportunityAlertEmail } from "@/lib/email/templates/new-opportunity-alert";
import { unsubscribeUrls } from "@/lib/email/unsubscribe-token";
import { calculateOpportunityMatch } from "@/lib/matching/engine";
import { loadMatchOpportunities, loadMatchStudents } from "@/lib/matching/inputs";
import { openOpportunitySql } from "@/lib/opportunities/status";
import { deadlineDate } from "@/lib/public/labels";
import { publicOpportunitySql } from "@/lib/public/queries";

/**
 * Alertas de processos novos compatíveis (RF13, D62–D63), rodados de hora em hora pelo cron da VM
 * (`pnpm jobs:alerts`). Sem cursor: olha os processos das últimas 72 h e a tabela de entregas impede repetir.
 */

// Desligados por decisão do autor (D65): o script agendado sai sem enviar. Religar é trocar para `true` e
// instalar o cron (docs/DEPLOY.md §10).
export const ALERTS_ENABLED = false;
export const ALERT_MIN_SCORE = 80; // Faixa alta (D12)
export const ALERT_WINDOW_HOURS = 72;
export const ALERT_MAX_PER_EMAIL = 5;
export const ALERT_MAX_PER_DAY = 10;
// Teto global em 24 h, somando as execuções: o plano gratuito do Resend aceita 100 e-mails por dia, e o resto da
// cota fica para os transacionais (candidatura, mudança de etapa, revisão), que não podem falhar por causa dos alertas.
export const ALERT_MAX_EMAILS_PER_DAY = 50;

const HOUR_MS = 3_600_000;

export type AlertRunResult = { candidates: number; emails: number; opportunities: number; failed: number };

const pairKey = (userId: string, opportunityId: string) => `${userId}:${opportunityId}`;

export async function sendOpportunityAlerts(opts: { now?: Date } = {}): Promise<AlertRunResult> {
  const now = opts.now ?? new Date();
  const result: AlertRunResult = { candidates: 0, emails: 0, opportunities: 0, failed: 0 };

  const candidates = await db
    .select({
      id: opportunities.id,
      slug: opportunities.slug,
      title: opportunities.title,
      deadlineAt: opportunities.deadlineAt,
      institutionId: opportunities.institutionId,
      projectId: opportunities.projectId,
      projectName: projects.name,
    })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(
      and(
        openOpportunitySql(now),
        publicOpportunitySql(),
        gt(opportunities.createdAt, new Date(now.getTime() - ALERT_WINDOW_HOURS * HOUR_MS)),
      ),
    );
  result.candidates = candidates.length;
  if (candidates.length === 0) return result;

  // Cada execução grava o mesmo `sent_at` em todos os pares de uma pessoa: um e-mail = um par (user_id, sent_at).
  const since = new Date(now.getTime() - 24 * HOUR_MS);
  const [{ emailsToday }] = await db
    .select({
      emailsToday: sql<number>`count(distinct (${opportunityAlertDeliveries.userId}, ${opportunityAlertDeliveries.sentAt}))::int`,
    })
    .from(opportunityAlertDeliveries)
    .where(gt(opportunityAlertDeliveries.sentAt, since));
  const budget = ALERT_MAX_EMAILS_PER_DAY - emailsToday;
  if (budget <= 0) return result;

  const subscribers = await db
    .select({ id: users.id, name: users.name, email: users.email, institutionId: users.institutionId })
    .from(studentProfiles)
    .innerJoin(users, eq(users.id, studentProfiles.userId))
    .where(
      and(
        eq(studentProfiles.emailAlertsEnabled, true),
        eq(users.isBanned, false),
        inArray(users.institutionId, [...new Set(candidates.map((c) => c.institutionId))]),
      ),
    )
    .orderBy(asc(users.id));
  const students = await loadMatchStudents(subscribers.map((s) => s.id));
  const recipients = subscribers.filter((s) => students.has(s.id));
  if (recipients.length === 0) return result;

  const userIds = recipients.map((r) => r.id);
  const opportunityIds = candidates.map((c) => c.id);
  const [inputs, members, applied, delivered, recent] = await Promise.all([
    loadMatchOpportunities(opportunityIds),
    db
      .select({ userId: projectMembers.userId, projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(
          inArray(projectMembers.userId, userIds),
          inArray(projectMembers.projectId, [...new Set(candidates.map((c) => c.projectId))]),
        ),
      ),
    db
      .select({ userId: applications.userId, opportunityId: applications.opportunityId })
      .from(applications)
      .where(and(inArray(applications.userId, userIds), inArray(applications.opportunityId, opportunityIds))),
    db
      .select({ userId: opportunityAlertDeliveries.userId, opportunityId: opportunityAlertDeliveries.opportunityId })
      .from(opportunityAlertDeliveries)
      .where(
        and(
          inArray(opportunityAlertDeliveries.userId, userIds),
          inArray(opportunityAlertDeliveries.opportunityId, opportunityIds),
        ),
      ),
    db
      .select({ userId: opportunityAlertDeliveries.userId, total: count() })
      .from(opportunityAlertDeliveries)
      .where(and(inArray(opportunityAlertDeliveries.userId, userIds), gt(opportunityAlertDeliveries.sentAt, since)))
      .groupBy(opportunityAlertDeliveries.userId),
  ]);
  const memberOf = new Set(members.map((m) => pairKey(m.userId, m.projectId)));
  const skip = new Set([...applied, ...delivered].map((r) => pairKey(r.userId, r.opportunityId)));
  const sentToday = new Map(recent.map((r) => [r.userId, r.total]));
  // Quando o teto aperta, quem recebeu menos nas últimas 24 h vem antes; empate pela ordem estável do id.
  const queue = [...recipients].sort((a, b) => (sentToday.get(a.id) ?? 0) - (sentToday.get(b.id) ?? 0));

  const env = getEnv();
  const profileUrl = new URL("/perfil", env.NEXT_PUBLIC_APP_URL).toString();

  for (const recipient of queue) {
    if (result.emails + result.failed >= budget) break;
    const room = Math.min(ALERT_MAX_PER_EMAIL, ALERT_MAX_PER_DAY - (sentToday.get(recipient.id) ?? 0));
    if (room <= 0) continue;
    const student = students.get(recipient.id)!;
    const picks = candidates
      .filter(
        (c) =>
          c.institutionId === recipient.institutionId &&
          !memberOf.has(pairKey(recipient.id, c.projectId)) &&
          !skip.has(pairKey(recipient.id, c.id)),
      )
      .flatMap((c) => {
        const input = inputs.get(c.id);
        const match = input ? calculateOpportunityMatch(student, input) : null;
        return match && match.score >= ALERT_MIN_SCORE ? [{ ...c, match }] : [];
      })
      .sort((a, b) => b.match.score - a.match.score || a.deadlineAt.getTime() - b.deadlineAt.getTime())
      .slice(0, room);
    if (picks.length === 0) continue;

    // Reserva antes de enviar: uma execução simultânea que chegue ao mesmo par não consegue a linha.
    const reserved = await db
      .insert(opportunityAlertDeliveries)
      .values(picks.map((p) => ({ userId: recipient.id, opportunityId: p.id, sentAt: now })))
      .onConflictDoNothing()
      .returning({ opportunityId: opportunityAlertDeliveries.opportunityId });
    const reservedIds = new Set(reserved.map((r) => r.opportunityId));
    const items = picks.filter((p) => reservedIds.has(p.id));
    if (items.length === 0) continue;

    const links = unsubscribeUrls(recipient.id, env.NEXT_PUBLIC_APP_URL);
    const alertItems: AlertItem[] = items.map((p) => ({
      title: p.title,
      projectName: p.projectName,
      url: new URL(`/processo/${p.slug}`, env.NEXT_PUBLIC_APP_URL).toString(),
      score: p.match.score,
      deadline: deadlineDate(p.deadlineAt),
      reasons: p.match.reasons,
    }));
    const ok = await sendEmail({
      to: recipient.email,
      subject:
        items.length === 1
          ? `Novo processo compatível: ${items[0].title}`
          : `${items.length} processos novos compatíveis com seu perfil`,
      react: createElement(NewOpportunityAlertEmail, {
        studentName: recipient.name,
        items: alertItems,
        profileUrl,
        unsubscribeUrl: links.page,
      }),
      headers: {
        "List-Unsubscribe": `<${links.oneClick}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    if (ok) {
      result.emails++;
      result.opportunities += items.length;
    } else {
      // Recusado pelo provedor: libera o par para a próxima execução, ainda dentro da janela.
      result.failed++;
      await db
        .delete(opportunityAlertDeliveries)
        .where(
          and(
            eq(opportunityAlertDeliveries.userId, recipient.id),
            inArray(opportunityAlertDeliveries.opportunityId, [...reservedIds]),
          ),
        );
    }
  }
  return result;
}
