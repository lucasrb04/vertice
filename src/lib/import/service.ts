import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { type Db, db, type Tx } from "@/db";
import { courses, opportunities, projectMembers, projects } from "@/db/schema";
import { type AuthUser, authorizeSystemAdmin } from "@/lib/auth/guards";
import { insertOpportunity, insertProjectWithFreeSlug } from "@/lib/projects/service";
import { scheduleVocabularyRebuild } from "@/lib/search/index-documents";
import { logAudit } from "@/lib/security/audit";
import { dayFromDeadline, todayInSaoPaulo } from "@/lib/time";
import { IMPORT_COLUMN_KEYS, REQUIRED_COLUMN_KEYS } from "./columns";
import { hasPersonalContact } from "./contact-scan";
import {
  CONTACT_IN_TEXT_WARNING,
  DUPLICATE_IN_DB,
  duplicateInFile,
  HIDDEN_PROJECT,
  NO_DEADLINE_WARNING,
  NO_LINK_WARNING,
  OWNED_PROJECT,
  PAST_DEADLINE_WARNING,
  projectDiffers,
} from "./messages";
import { readImportFile } from "./read-file";
import { normalizeKey, type RowOrigin, type ValidRow, validateRow } from "./rows";

export type ImportRowStatus = "NEW_PROJECT" | "EXISTING_PROJECT" | "DUPLICATE" | "ERROR";

export type ImportRowReport = {
  line: number;
  projectName: string;
  title: string;
  deadline: string | null;
  origin: RowOrigin;
  status: ImportRowStatus;
  messages: string[];
};

export type ImportReport = {
  rows: ImportRowReport[];
  summary: { ready: number; projects: number; newProjects: number; duplicates: number; errors: number };
};

export type ImportFile = { name: string; text: string; bytes: number };

type FileFailure = { ok: false; message: string };
type ImportOpts = { now?: Date; ipAddress?: string | null };

/** Grupo de linhas publicáveis de um mesmo projeto; `projectId` nulo = projeto novo. */
type PublishGroup = { projectId: string | null; base: ValidRow; rows: ValidRow[] };
type Plan = { report: ImportReport; groups: PublishGroup[] };

const ADMIN_PATH = "/admin/importar";

/**
 * Lê, valida e resolve o arquivo contra o banco, sem gravar (D68). Prévia e publicação usam este mesmo plano;
 * a publicação o refaz dentro da transação, sob a trava, para nada da prévia ser confiado.
 */
async function planImport(
  executor: Db | Tx,
  admin: AuthUser,
  file: ImportFile,
  now: Date,
): Promise<FileFailure | Plan> {
  const read = readImportFile(file.text, {
    bytes: file.bytes,
    knownColumns: IMPORT_COLUMN_KEYS,
    requiredColumns: REQUIRED_COLUMN_KEYS,
  });
  if (!read.ok) return read;

  const courseRows = await executor
    .select({ id: courses.id, code: courses.code })
    .from(courses)
    .where(eq(courses.institutionId, admin.institutionId));
  const courseIdByCode = new Map(courseRows.map((c) => [c.code.toUpperCase(), c.id]));
  const today = todayInSaoPaulo(now);

  const reports = new Map<number, ImportRowReport>();
  const groups = new Map<string, ValidRow[]>();
  for (const raw of read.rows) {
    const result = validateRow(raw, { today, courseIdByCode });
    if (!result.ok) {
      const { line, projectName, title, origin, errors } = result.row;
      reports.set(line, { line, projectName, title, deadline: null, origin, status: "ERROR", messages: errors });
      continue;
    }
    const group = groups.get(result.row.projectKey) ?? [];
    group.push(result.row);
    groups.set(result.row.projectKey, group);
  }

  const homonymRows = (
    await executor
      .select({ id: projects.id, name: projects.name, status: projects.status })
      .from(projects)
      .where(eq(projects.institutionId, admin.institutionId))
      .orderBy(asc(projects.createdAt), asc(projects.id))
  ).filter((p) => groups.has(normalizeKey(p.name)));
  const owned =
    homonymRows.length === 0
      ? new Set<string>()
      : new Set(
          (
            await executor
              .selectDistinct({ projectId: projectMembers.projectId })
              .from(projectMembers)
              .where(
                inArray(
                  projectMembers.projectId,
                  homonymRows.map((p) => p.id),
                ),
              )
          ).map((m) => m.projectId),
        );
  const candidates = homonymRows.map((p) => ({ ...p, hasMembers: owned.has(p.id) }));

  const publishGroups: PublishGroup[] = [];
  for (const [key, rows] of groups) {
    const base = rows[0];
    const report = (row: ValidRow, status: ImportRowStatus, messages: string[]) =>
      reports.set(row.line, {
        line: row.line,
        projectName: row.project.name,
        title: row.opportunity.title,
        deadline: row.opportunity.deadline,
        origin: row.origin,
        status,
        messages,
      });

    const homonyms = candidates.filter((p) => normalizeKey(p.name) === key);
    const target = homonyms.find((p) => !p.hasMembers && p.status === "ACTIVE");
    const refusal = homonyms.some((p) => p.hasMembers)
      ? OWNED_PROJECT
      : homonyms.length > 0 && !target
        ? HIDDEN_PROJECT
        : null;
    if (refusal) {
      for (const row of rows) report(row, "ERROR", [refusal]);
      continue;
    }

    const seen = new Map<string, number>();
    if (target) {
      const existing = await executor
        .select({
          title: opportunities.title,
          externalUrl: opportunities.externalUrl,
          deadlineAt: opportunities.deadlineAt,
        })
        .from(opportunities)
        .where(eq(opportunities.projectId, target.id));
      for (const o of existing)
        seen.set(duplicateKey(normalizeKey(o.title), o.externalUrl, o.deadlineAt && dayFromDeadline(o.deadlineAt)), 0);
    }

    const publishable: ValidRow[] = [];
    const baseProject = JSON.stringify(base.project);
    for (const row of rows) {
      const dupKey = duplicateKey(row.titleKey, row.opportunity.externalUrl, row.opportunity.deadline);
      const firstLine = seen.get(dupKey);
      if (firstLine !== undefined) {
        report(row, "DUPLICATE", [firstLine === 0 ? DUPLICATE_IN_DB : duplicateInFile(firstLine)]);
        continue;
      }
      seen.set(dupKey, row.line);
      const { deadline, applyByContact } = row.opportunity;
      const warnings = [
        ...(JSON.stringify(row.project) === baseProject ? [] : [projectDiffers(base.line)]),
        ...(deadline === null ? [NO_DEADLINE_WARNING] : deadline < today ? [PAST_DEADLINE_WARNING] : []),
        ...(applyByContact ? [NO_LINK_WARNING] : []),
        ...([row.project.shortDescription, row.project.description, row.opportunity.description].some(
          (text) => text && hasPersonalContact(text),
        )
          ? [CONTACT_IN_TEXT_WARNING]
          : []),
      ];
      report(row, target ? "EXISTING_PROJECT" : "NEW_PROJECT", warnings);
      publishable.push(row);
    }
    if (publishable.length > 0) publishGroups.push({ projectId: target?.id ?? null, base, rows: publishable });
  }

  const rows = [...reports.values()].sort((a, b) => a.line - b.line);
  const count = (status: ImportRowStatus) => rows.filter((r) => r.status === status).length;
  return {
    report: {
      rows,
      summary: {
        ready: count("NEW_PROJECT") + count("EXISTING_PROJECT"),
        projects: publishGroups.length,
        newProjects: publishGroups.filter((g) => g.projectId === null).length,
        duplicates: count("DUPLICATE"),
        errors: count("ERROR"),
      },
    },
    groups: publishGroups,
  };
}

function duplicateKey(titleKey: string, externalUrl: string | null, deadline: string | null): string {
  return JSON.stringify([titleKey, externalUrl, deadline]);
}

export async function previewImport(
  admin: AuthUser,
  file: ImportFile,
  opts: ImportOpts = {},
): Promise<FileFailure | { ok: true; report: ImportReport }> {
  await authorizeSystemAdmin(admin, { path: ADMIN_PATH, ipAddress: opts.ipAddress ?? null });
  const plan = await planImport(db, admin, file, opts.now ?? new Date());
  return "ok" in plan ? plan : { ok: true, report: plan.report };
}

export async function publishImport(
  admin: AuthUser,
  file: ImportFile,
  opts: ImportOpts = {},
): Promise<
  FileFailure | { ok: true; report: ImportReport; published: Array<{ line: number; slug: string; title: string }> }
> {
  await authorizeSystemAdmin(admin, { path: ADMIN_PATH, ipAddress: opts.ipAddress ?? null });
  const now = opts.now ?? new Date();

  const outcome = await db.transaction(async (tx) => {
    // Duas importações ao mesmo tempo: a segunda espera e já enxerga o que a primeira criou (vira duplicada).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`import:${admin.institutionId}`}))`);
    const plan = await planImport(tx, admin, file, now);
    if ("ok" in plan) return plan;

    const created: Array<{ line: number; origin: RowOrigin; projectId: string; opportunityId: string }> = [];
    for (const group of plan.groups) {
      let projectId = group.projectId;
      if (!projectId) {
        ({ id: projectId } = await insertProjectWithFreeSlug(tx, admin.institutionId, {
          ...group.base.project,
          importedAt: now,
          importedByUserId: admin.id,
        }));
        await logAudit(
          {
            institutionId: admin.institutionId,
            actorUserId: admin.id,
            action: "PROJECT_IMPORTED",
            targetType: "PROJECT",
            targetId: projectId,
            metadata: { fileName: file.name, line: group.base.line },
            ipAddress: opts.ipAddress ?? null,
          },
          tx,
        );
      }
      for (const row of group.rows) {
        const opportunityId = await insertOpportunity(
          tx,
          { user: admin, projectId, skipTagRateLimit: true },
          row.opportunity,
        );
        created.push({ line: row.line, origin: row.origin, projectId, opportunityId });
      }
    }

    await logAudit(
      {
        institutionId: admin.institutionId,
        actorUserId: admin.id,
        action: "PROCESSES_IMPORTED",
        targetType: "PROJECT",
        targetId: null,
        metadata: { fileName: file.name, summary: plan.report.summary, rows: created },
        ipAddress: opts.ipAddress ?? null,
      },
      tx,
    );

    const ids = created.map((c) => c.opportunityId);
    const slugRows =
      ids.length === 0
        ? []
        : await tx
            .select({ id: opportunities.id, slug: opportunities.slug, title: opportunities.title })
            .from(opportunities)
            .where(and(eq(opportunities.institutionId, admin.institutionId), inArray(opportunities.id, ids)));
    const byId = new Map(slugRows.map((r) => [r.id, r]));
    const published = created.map((c) => ({
      line: c.line,
      slug: byId.get(c.opportunityId)!.slug,
      title: byId.get(c.opportunityId)!.title,
    }));
    return { ok: true as const, report: plan.report, published };
  });

  if (outcome.ok && outcome.published.length > 0) await scheduleVocabularyRebuild(admin.institutionId);
  return outcome;
}
