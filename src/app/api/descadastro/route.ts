import { getEnv } from "@/env";
import { verifyUnsubscribeToken } from "@/lib/email/unsubscribe-token";
import { disableEmailAlerts } from "@/lib/profile/service";

/**
 * Descadastro em um clique do RFC 8058 (D64): o cliente de e-mail faz POST no endereço do cabeçalho
 * `List-Unsubscribe`, sem cookie e sem a origem da aplicação. O token basta: ele só desliga os alertas.
 */
export async function POST(request: Request): Promise<Response> {
  const userId = verifyUnsubscribeToken(new URL(request.url).searchParams.get("token"));
  if (!userId) return new Response(null, { status: 400 });
  await disableEmailAlerts(userId);
  return new Response(null, { status: 200 });
}

/** Quem abre o endereço do cabeçalho no navegador vai para a página com o botão; o GET não desliga nada. */
export async function GET(request: Request): Promise<Response> {
  const target = new URL("/descadastro", getEnv().NEXT_PUBLIC_APP_URL);
  const token = new URL(request.url).searchParams.get("token");
  if (token) target.searchParams.set("token", token);
  return new Response(null, { status: 303, headers: { location: target.toString() } });
}
