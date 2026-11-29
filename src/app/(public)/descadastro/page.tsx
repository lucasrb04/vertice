import type { Metadata } from "next";
import Link from "next/link";
import { INVALID_UNSUBSCRIBE_LINK, verifyUnsubscribeToken } from "@/lib/email/unsubscribe-token";
import { UnsubscribeForm } from "./unsubscribe-form";

export const metadata: Metadata = {
  title: "Desligar alertas por e-mail — Vértice",
  robots: { index: false, follow: false },
};

/**
 * Link "Desligar estes alertas" dos e-mails (D64). Sem login: o token assinado basta. Abrir a página não
 * desliga nada (antivírus de e-mail seguem os links); só o botão.
 */
export default async function DescadastroPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token: raw } = await searchParams;
  const token = Array.isArray(raw) ? raw[0] : raw;
  const valid = verifyUnsubscribeToken(token) !== null;

  return (
    <section className="mx-auto max-w-[520px] px-4 pt-10 sm:pt-16">
      <div className="rounded-[20px] bg-surface p-6 shadow-card sm:p-9">
        <h1 className="text-[1.75rem] leading-tight font-extrabold text-ink">Desligar alertas por e-mail</h1>
        {valid && token ? (
          <>
            <p className="mt-3 text-ink-2">
              Você deixa de receber os e-mails com processos novos compatíveis com o seu perfil. Os avisos das suas
              candidaturas continuam chegando.
            </p>
            <UnsubscribeForm token={token} />
          </>
        ) : (
          <>
            <p
              role="alert"
              className="mt-4 rounded-xl border border-danger-ink/25 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
            >
              {INVALID_UNSUBSCRIBE_LINK}
            </p>
            <p className="mt-4 text-ink-2">
              Você também pode desligar os alertas em{" "}
              <Link href="/perfil" className="font-semibold text-ink underline underline-offset-4 hover:decoration-2">
                Meu perfil
              </Link>
              .
            </p>
          </>
        )}
      </div>
    </section>
  );
}
