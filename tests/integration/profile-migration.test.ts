import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { studentProfiles } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { applyToOpportunity } from "@/lib/applications/service";
import { applicationLimiter } from "@/lib/security/rate-limit";
import { resetDb } from "../helpers/db";
import { mkCourse, mkOpportunity, mkProject, mkUser } from "../helpers/fixtures";

const ALERTS_MIGRATION_INDEX = 10;

beforeEach(async () => {
  await resetDb();
  await runSeed();
  applicationLimiter.reset();
});

const alertsOf = async (userId: string) => {
  const [row] = await db
    .select({ on: studentProfiles.emailAlertsEnabled })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId));
  return row?.on;
};

/** SQL da migration que tornou os alertas opt-in (D56), em trechos executáveis. */
function alertsMigrationStatements(): string[] {
  const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")) as {
    entries: Array<{ idx: number; tag: string }>;
  };
  const entry = journal.entries.find((e) => e.idx === ALERTS_MIGRATION_INDEX);
  if (!entry) throw new Error("Migration dos alertas ausente do journal.");
  return readFileSync(`drizzle/${entry.tag}.sql`, "utf8")
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
}

describe("alertas por e-mail só com opção explícita (D56)", () => {
  it("linha nova nasce com alertas desligados", async () => {
    const user = await mkUser("novo@unifei.edu.br");
    await db.insert(studentProfiles).values({ userId: user.id });
    expect(await alertsOf(user.id)).toBe(false);
  });

  it("reaplicar a migration desliga os alertas de quem não optou", async () => {
    const user = await mkUser("antigo@unifei.edu.br");
    await db.insert(studentProfiles).values({ userId: user.id, emailAlertsEnabled: true });
    for (const statement of alertsMigrationStatements()) await db.execute(sql.raw(statement));
    expect(await alertsOf(user.id)).toBe(false);
  });

  it("candidatura cria o perfil com alertas desligados", async () => {
    const project = await mkProject();
    const opp = await mkOpportunity(project.id, { internalSelectionEnabled: true });
    const student = await mkUser("candidato@unifei.edu.br");
    const course = await mkCourse("CCO");
    await applyToOpportunity(student, { opportunitySlug: opp.slug, courseId: course.id, currentSemester: 3 });
    expect(await alertsOf(student.id)).toBe(false);
  });
});
