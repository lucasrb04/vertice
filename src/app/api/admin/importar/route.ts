import { z } from "zod";
import { getEnv } from "@/env";
import { NotFoundError, UnauthorizedError } from "@/lib/auth/errors";
import { type AuthUser, requireSystemAdmin } from "@/lib/auth/guards";
import { IMPORT_MAX_BYTES } from "@/lib/import/columns";
import { NOT_UTF8 } from "@/lib/import/read-file";
import { previewImport, publishImport } from "@/lib/import/service";
import { getRequestIp } from "@/lib/security/request-ip";

/** Arquivo de 1 MB mais a moldura do multipart. */
const MAX_BODY_BYTES = 1_100_000;

const formSchema = z.object({ modo: z.enum(["previa", "publicar"]), arquivo: z.instanceof(File) });

const json = (status: number, body: unknown = null) => Response.json(body, { status });

/**
 * Importação de processos (D68). Fica numa rota, não numa Server Action, porque o arquivo pode ter 1 MB e o limite
 * de corpo das actions (`next.config.ts`) é 100 kB para o resto do site. Só aceita a própria origem, como o
 * `/api/sign-out`, e só `SYSTEM_ADMIN` (o serviço confere de novo).
 */
export async function POST(request: Request): Promise<Response> {
  const appOrigin = new URL(getEnv().NEXT_PUBLIC_APP_URL).origin;
  if (request.headers.get("origin") !== appOrigin) return json(403);

  let admin: AuthUser;
  try {
    admin = await requireSystemAdmin("/admin/importar");
  } catch (err) {
    if (err instanceof UnauthorizedError) return json(401);
    if (err instanceof NotFoundError) return json(404);
    throw err;
  }

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return json(413, { ok: false, message: "O arquivo passa de 1 MB." });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json(400);
  }
  const parsed = formSchema.safeParse({ modo: form.get("modo"), arquivo: form.get("arquivo") });
  if (!parsed.success) return json(400);
  const { modo, arquivo } = parsed.data;
  if (arquivo.size > IMPORT_MAX_BYTES) return json(413, { ok: false, message: "O arquivo passa de 1 MB." });

  // Decodificação estrita: Windows-1252 (o padrão do Excel em pt-BR) falha aqui, e um "�" que já veio no texto passa.
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await arquivo.arrayBuffer());
  } catch {
    return json(200, { ok: false, message: NOT_UTF8 });
  }
  const file = { name: arquivo.name.slice(0, 200), text, bytes: arquivo.size };
  const opts = { ipAddress: getRequestIp(request.headers) };
  return json(200, modo === "previa" ? await previewImport(admin, file, opts) : await publishImport(admin, file, opts));
}
