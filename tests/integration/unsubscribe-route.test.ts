import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/descadastro/route";
import { db } from "@/db";
import { studentProfiles, users } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { createUnsubscribeToken } from "@/lib/email/unsubscribe-token";
import { resetDb } from "../helpers/db";
import { mkUser } from "../helpers/fixtures";

beforeEach(async () => {
  await resetDb();
  await runSeed();
});

let seq = 0;
async function subscribed() {
  const user = await mkUser(`desc${seq++}@unifei.edu.br`);
  await db.insert(studentProfiles).values({ userId: user.id, emailAlertsEnabled: true });
  return user;
}
const alertsOn = async (userId: string) =>
  (await db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)))[0]?.emailAlertsEnabled;

// O one-click do RFC 8058 chega como formulário, sem cookie nem origem da aplicação.
const post = (token: string) =>
  POST(
    new Request(`http://localhost/api/descadastro?token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
  );

describe("POST /api/descadastro (one-click)", () => {
  it("token válido desliga os alertas e responde 200", async () => {
    const user = await subscribed();
    const res = await post(createUnsubscribeToken(user.id));
    expect(res.status).toBe(200);
    expect(await alertsOn(user.id)).toBe(false);
  });

  it("token adulterado responde 400 e não mexe em nada", async () => {
    const user = await subscribed();
    const res = await post(`${createUnsubscribeToken(user.id)}x`);
    expect(res.status).toBe(400);
    expect(await alertsOn(user.id)).toBe(true);
  });

  it("sem token responde 400", async () => {
    const res = await POST(new Request("http://localhost/api/descadastro", { method: "POST" }));
    expect(res.status).toBe(400);
  });

  it("token de usuário apagado responde 200 sem erro", async () => {
    const user = await subscribed();
    const token = createUnsubscribeToken(user.id);
    await db.delete(users).where(eq(users.id, user.id));
    expect((await post(token)).status).toBe(200);
  });
});

describe("GET /api/descadastro", () => {
  it("leva à página de confirmação com o mesmo token, sem desligar", async () => {
    const user = await subscribed();
    const token = createUnsubscribeToken(user.id);
    const res = await GET(new Request(`http://localhost/api/descadastro?token=${encodeURIComponent(token)}`));
    expect(res.status).toBe(303);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/descadastro");
    expect(location.searchParams.get("token")).toBe(token);
    expect(await alertsOn(user.id)).toBe(true);
  });
});
