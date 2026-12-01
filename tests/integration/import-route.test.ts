import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { opportunities } from "@/db/schema";
import { runSeed } from "@/db/seed";
import { buildTemplateCsv } from "@/lib/import/template";
import { resetDb } from "../helpers/db";
import { mkUser } from "../helpers/fixtures";

// Só as bordas do Next são substituídas (headers() e a sessão crua); serviço e banco rodam de verdade.
const state = vi.hoisted(() => ({ sessionUserId: null as string | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "10.0.0.9" }) }));
vi.mock("@/lib/auth/session", () => ({
  getSessionUser: async () => (state.sessionUserId ? { id: state.sessionUserId } : null),
}));

const { POST } = await import("@/app/api/admin/importar/route");

const ORIGIN = "http://localhost:3000";

function request(opts: { origin?: string; modo?: string; file?: File; headers?: Record<string, string> } = {}) {
  const form = new FormData();
  if (opts.modo !== undefined) form.set("modo", opts.modo);
  if (opts.file) form.set("arquivo", opts.file);
  return new Request(`${ORIGIN}/api/admin/importar`, {
    method: "POST",
    headers: { origin: opts.origin ?? ORIGIN, ...opts.headers },
    body: form,
  });
}

/** O modelo com o prazo trocado por um dia depois de hoje, para a linha ser válida em qualquer data. */
const validCsv = () => new File([buildTemplateCsv().replace("11/03/2027", "31/12/2099")], "vagas.csv");

beforeEach(async () => {
  await resetDb();
  await runSeed();
  state.sessionUserId = (await mkUser("admin@unifei.edu.br", { systemRole: "SYSTEM_ADMIN" })).id;
});

describe("POST /api/admin/importar", () => {
  it("recusa outra origem com 403", async () => {
    const res = await POST(request({ origin: "https://evil.example", modo: "previa", file: validCsv() }));
    expect(res.status).toBe(403);
  });

  it("sem sessão responde 401", async () => {
    state.sessionUserId = null;
    expect((await POST(request({ modo: "previa", file: validCsv() }))).status).toBe(401);
  });

  it("usuário comum recebe 404", async () => {
    state.sessionUserId = (await mkUser("aluno@unifei.edu.br")).id;
    expect((await POST(request({ modo: "publicar", file: validCsv() }))).status).toBe(404);
    expect(await db.select().from(opportunities)).toHaveLength(0);
  });

  it("modo inválido ou sem arquivo responde 400", async () => {
    expect((await POST(request({ modo: "apagar", file: validCsv() }))).status).toBe(400);
    expect((await POST(request({ modo: "previa" }))).status).toBe(400);
  });

  it("corpo declarado grande demais responde 413 sem ler o arquivo", async () => {
    const res = await POST(request({ modo: "previa", file: validCsv(), headers: { "content-length": "1100001" } }));
    expect(res.status).toBe(413);
  });

  it("arquivo acima de 1 MB responde 413", async () => {
    const big = new File(["a".repeat(1_000_001)], "grande.csv");
    const res = await POST(request({ modo: "previa", file: big }));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ ok: false, message: "O arquivo passa de 1 MB." });
  });

  it("prévia devolve o relatório sem gravar", async () => {
    const res = await POST(request({ modo: "previa", file: validCsv() }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.report.summary.ready).toBe(1);
    expect(await db.select().from(opportunities)).toHaveLength(0);
  });

  it("publicar grava e devolve os processos publicados", async () => {
    const res = await POST(request({ modo: "publicar", file: validCsv() }));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.published).toHaveLength(1);
    expect(await db.select().from(opportunities)).toHaveLength(1);
  });

  it("um \uFFFD legítimo no texto (UTF-8 válido) não recusa o arquivo", async () => {
    const csv = buildTemplateCsv()
      .replace("11/03/2027", "31/12/2099")
      .replace("Processo seletivo", "Processo � seletivo");
    const body = await (await POST(request({ modo: "previa", file: new File([csv], "vagas.csv") }))).json();
    expect(body.ok).toBe(true);
    expect(body.report.summary.ready).toBe(1);
  });

  it("bytes que não são UTF-8 viram o erro de encoding", async () => {
    const latin1 = new File([new Uint8Array([0x70, 0x72, 0x6f, 0x6a, 0xe7, 0x0a])], "latin1.csv");
    const body = await (await POST(request({ modo: "previa", file: latin1 }))).json();
    expect(body).toEqual({ ok: false, message: "Salve o arquivo como CSV UTF-8." });
  });
});
