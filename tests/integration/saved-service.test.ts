import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { opportunities, savedOpportunities } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { NotFoundError } from "@/lib/auth/errors";
import { DomainError, ValidationError } from "@/lib/domain-errors";
import {
  listSavedOpportunities,
  SAVED_LIMIT,
  SAVED_LIMIT_REACHED,
  savedIdsAmong,
  saveOpportunity,
  unsaveOpportunity,
} from "@/lib/saved/service";
import { resetDb } from "../helpers/db";
import { mkForeignInstitution, mkOpportunity, mkProject, mkUser } from "../helpers/fixtures";

const DAY = 24 * 3_600_000;

beforeEach(async () => {
  await resetDb();
  await runSeed();
});

async function rows(userId: string) {
  return db.select().from(savedOpportunities).where(eq(savedOpportunities.userId, userId));
}

describe("saveOpportunity / unsaveOpportunity", () => {
  it("salvar duas vezes, ou ao mesmo tempo, deixa uma linha só", async () => {
    const user = await mkUser("ana@unifei.edu.br");
    const opp = await mkOpportunity((await mkProject()).id);
    await saveOpportunity(user, { opportunityId: opp.id });
    await saveOpportunity(user, { opportunityId: opp.id });
    await Promise.all([
      saveOpportunity(user, { opportunityId: opp.id }),
      saveOpportunity(user, { opportunityId: opp.id }),
    ]);
    expect(await rows(user.id)).toHaveLength(1);
  });

  it("remove, e remover o que não está salvo não é erro", async () => {
    const user = await mkUser("ana@unifei.edu.br");
    const opp = await mkOpportunity((await mkProject()).id);
    await saveOpportunity(user, { opportunityId: opp.id });
    await unsaveOpportunity(user, { opportunityId: opp.id });
    expect(await rows(user.id)).toHaveLength(0);
    await expect(unsaveOpportunity(user, { opportunityId: opp.id })).resolves.toBeUndefined();
  });

  it("cada um só mexe nos próprios salvos", async () => {
    const ana = await mkUser("ana@unifei.edu.br");
    const bia = await mkUser("bia@unifei.edu.br");
    const opp = await mkOpportunity((await mkProject()).id);
    await saveOpportunity(ana, { opportunityId: opp.id });
    await unsaveOpportunity(bia, { opportunityId: opp.id });
    expect(await rows(ana.id)).toHaveLength(1);
    expect(await listSavedOpportunities(bia)).toEqual([]);
    expect(await savedIdsAmong(bia.id, [opp.id])).toEqual(new Set());
  });

  it("só salva processo aberto e público da própria instituição", async () => {
    const user = await mkUser("ana@unifei.edu.br");
    const project = await mkProject();
    const expired = await mkOpportunity(project.id, { deadlineAt: new Date(Date.now() - DAY) });
    const closed = await mkOpportunity(project.id, { status: "CLOSED", closedAt: new Date() });
    const hidden = await mkOpportunity(project.id, { status: "UNDER_REVIEW" });
    const suspended = await mkOpportunity((await mkProject({ status: "SUSPENDED" })).id);
    const foreign = await mkOpportunity((await mkProject({ institutionId: (await mkForeignInstitution()).id })).id);
    for (const opp of [expired, closed, hidden, suspended, foreign]) {
      await expect(saveOpportunity(user, { opportunityId: opp.id })).rejects.toBeInstanceOf(NotFoundError);
    }
    await expect(saveOpportunity(user, { opportunityId: crypto.randomUUID() })).rejects.toBeInstanceOf(NotFoundError);
    expect(await rows(user.id)).toHaveLength(0);
  });

  it("id inválido é erro de validação", async () => {
    const user = await mkUser("ana@unifei.edu.br");
    await expect(saveOpportunity(user, { opportunityId: "1" })).rejects.toBeInstanceOf(ValidationError);
    await expect(unsaveOpportunity(user, {})).rejects.toBeInstanceOf(ValidationError);
  });

  it(`recusa o ${SAVED_LIMIT + 1}º salvo`, async () => {
    const user = await mkUser("ana@unifei.edu.br");
    const project = await mkProject();
    const opps = await Promise.all(Array.from({ length: SAVED_LIMIT + 1 }, () => mkOpportunity(project.id)));
    await db
      .insert(savedOpportunities)
      .values(opps.slice(0, SAVED_LIMIT).map((o) => ({ userId: user.id, opportunityId: o.id })));
    const err = await saveOpportunity(user, { opportunityId: opps[SAVED_LIMIT].id }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DomainError);
    expect((err as DomainError).userMessage).toBe(SAVED_LIMIT_REACHED);
    // Salvar de novo um que já está salvo não esbarra no limite.
    await expect(saveOpportunity(user, { opportunityId: opps[0].id })).resolves.toBeUndefined();
  });
});

describe("listSavedOpportunities", () => {
  it("abertos pelo prazo mais próximo, depois encerrados do mais recente; oculto pela moderação some", async () => {
    const user = await mkUser("ana@unifei.edu.br");
    const project = await mkProject({ name: "Laboratório X" });
    const now = Date.now();
    const far = await mkOpportunity(project.id, { title: "Longe", deadlineAt: new Date(now + 20 * DAY) });
    const near = await mkOpportunity(project.id, { title: "Perto", deadlineAt: new Date(now + 2 * DAY) });
    const oldClosed = await mkOpportunity(project.id, { title: "Antigo" });
    const newClosed = await mkOpportunity(project.id, { title: "Recente" });
    const hidden = await mkOpportunity(project.id, { title: "Oculto" });
    for (const opp of [far, near, oldClosed, newClosed, hidden]) await saveOpportunity(user, { opportunityId: opp.id });
    // Encerram e são ocultados depois de salvos.
    await db
      .update(opportunities)
      .set({ status: "CLOSED", closedAt: new Date(now - 5 * DAY) })
      .where(eq(opportunities.id, oldClosed.id));
    await db
      .update(opportunities)
      .set({ deadlineAt: new Date(now - DAY) })
      .where(eq(opportunities.id, newClosed.id));
    await db.update(opportunities).set({ status: "UNDER_REVIEW" }).where(eq(opportunities.id, hidden.id));

    const list = await listSavedOpportunities(user);
    expect(list.map((i) => i.title)).toEqual(["Perto", "Longe", "Recente", "Antigo"]);
    expect(list[0]).toMatchObject({ slug: near.slug, projectName: "Laboratório X", isOpen: true, closedOn: null });
    expect(list[2]).toMatchObject({ isOpen: false });
    expect(list[2].closedOn).toBeInstanceOf(Date);
    // Contínuo (D69): aberto, depois dos abertos com prazo.
    const rolling = await mkOpportunity(project.id, { title: "Contínuo", deadlineAt: null });
    await saveOpportunity(user, { opportunityId: rolling.id });
    expect((await listSavedOpportunities(user)).map((i) => i.title)).toEqual([
      "Perto",
      "Longe",
      "Contínuo",
      "Recente",
      "Antigo",
    ]);
    expect(await savedIdsAmong(user.id, [near.id, hidden.id, crypto.randomUUID()])).toEqual(
      new Set([near.id, hidden.id]),
    );
    expect(await savedIdsAmong(user.id, [])).toEqual(new Set());
  });
});
