import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { cookies } from "next/headers";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SkipLinks } from "@/components/layout/skip-links";
import { CONTRAST_COOKIE, parseContrast } from "@/lib/contrast";
import "./globals.css";

const heading = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});
const sans = Figtree({ variable: "--font-figtree", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "Vértice — UNIFEI",
  description: "Plataforma de divulgação de vagas, ICs, extensão e projetos especiais da UNIFEI.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // As páginas já são dinâmicas (o cabeçalho lê a sessão): ler o cookie aqui renderiza o alto contraste sem piscar.
  const contrast = parseContrast((await cookies()).get(CONTRAST_COOKIE)?.value);
  return (
    <html lang="pt-BR" data-contrast={contrast ?? undefined} className={`${heading.variable} ${sans.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <SkipLinks />
        <SiteHeader />
        {/* Destino do link de salto, que dá o foco só enquanto ele dura; o foco aqui só marca o ponto de partida
            do próximo Tab, por isso sem contorno. */}
        <main id="conteudo" className="flex-1 outline-none">
          {children}
        </main>
        <SiteFooter contrast={contrast} />
      </body>
    </html>
  );
}
