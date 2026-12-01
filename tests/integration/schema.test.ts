import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { institutions, opportunities, opportunityAlertDeliveries, projects, users } from "@/db/schema";
import { resetDb } from "../helpers/db";

describe("schema", () => {
  beforeEach(resetDb);

  it("tem as extensões pg_trgm, unaccent, fuzzystrmatch e uuid-ossp", async () => {
    const rows = await db.execute(sql`select extname from pg_extension`);
    const names = rows.rows.map((r) => r.extname);
    expect(names).toEqual(expect.arrayContaining(["pg_trgm", "unaccent", "fuzzystrmatch", "uuid-ossp"]));
  });

  async function setup(suffix: string) {
    const [inst] = await db
      .insert(institutions)
      .values({ slug: `t${suffix}`, name: "T", shortName: "T" })
      .returning();
    const [proj] = await db
      .insert(projects)
      .values({
        institutionId: inst.id,
        slug: "p",
        name: "P",
        shortDescription: "d",
        category: "LAB_GROUP",
        contactEmail: "p@x.com",
      })
      .returning();
    return { inst, proj };
  }

  it("recusa processo sem link do edital e sem seleção pela plataforma (CHECK)", async () => {
    const { inst, proj } = await setup("a");
    // O Drizzle embrulha o erro do pg: o nome da constraint fica em `cause`.
    const err = await db
      .insert(opportunities)
      .values({
        institutionId: inst.id,
        projectId: proj.id,
        slug: "v",
        title: "V",
        description: "d",
        internalSelectionEnabled: false,
        deadlineAt: new Date(),
      })
      .then(
        () => null,
        (e: unknown) => e as { cause?: { constraint?: string } },
      );
    expect(err?.cause?.constraint).toBe("opportunities_has_channel");
  });

  it("aceita processo só com inscrição pelo contato e sem prazo (D69)", async () => {
    const { inst, proj } = await setup("c");
    const [opp] = await db
      .insert(opportunities)
      .values({
        institutionId: inst.id,
        projectId: proj.id,
        slug: "v",
        title: "V",
        description: "d",
        applyByContact: true,
        deadlineAt: null,
      })
      .returning();
    expect(opp).toMatchObject({ applyByContact: true, deadlineAt: null, externalUrl: null });
  });

  it("aceita projeto sem e-mail de contato (importado, D69)", async () => {
    const { inst } = await setup("d");
    const [proj] = await db
      .insert(projects)
      .values({
        institutionId: inst.id,
        slug: "sem-email",
        name: "Sem e-mail",
        shortDescription: "d",
        category: "LAB_GROUP",
        contactEmail: null,
      })
      .returning();
    expect(proj.contactEmail).toBeNull();
  });

  it("aceita processo só com link do edital", async () => {
    const { inst, proj } = await setup("b");
    const [opp] = await db
      .insert(opportunities)
      .values({
        institutionId: inst.id,
        projectId: proj.id,
        slug: "v",
        title: "V",
        description: "d",
        internalSelectionEnabled: false,
        deadlineAt: new Date(),
        externalUrl: "https://unifei.edu.br/edital.pdf",
      })
      .returning();
    expect(opp.id).toBeTruthy();
  });

  it("projeto criado fora da importação tem os marcadores de importado nulos (D68)", async () => {
    const { proj } = await setup("imp");
    const rows = await db.execute(sql`select imported_at, imported_by_user_id from projects where id = ${proj.id}`);
    expect(rows.rows[0]).toEqual({ imported_at: null, imported_by_user_id: null });
  });

  it("gera ids uuid", async () => {
    const [inst] = await db.insert(institutions).values({ slug: "u", name: "U", shortName: "U" }).returning();
    expect(inst.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("recusa a mesma entrega de alerta duas vezes (índice único)", async () => {
    const { inst, proj } = await setup("al");
    const [opp] = await db
      .insert(opportunities)
      .values({
        institutionId: inst.id,
        projectId: proj.id,
        slug: "v",
        title: "V",
        description: "d",
        deadlineAt: new Date(),
        externalUrl: "https://unifei.edu.br/edital.pdf",
      })
      .returning();
    const [user] = await db
      .insert(users)
      .values({ institutionId: inst.id, name: "A", email: "a@unifei.edu.br" })
      .returning();
    const row = { userId: user.id, opportunityId: opp.id };
    await db.insert(opportunityAlertDeliveries).values(row);
    await expect(db.insert(opportunityAlertDeliveries).values(row)).rejects.toThrow();
  });
});
