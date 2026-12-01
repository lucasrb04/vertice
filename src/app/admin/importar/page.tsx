import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ImportForm } from "@/components/admin/import-form";
import { Shell } from "@/components/layout/shell";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { requireSystemAdminPage } from "@/lib/auth/guards";
import { buildAiInstructions, buildTemplateCsv } from "@/lib/import/template";

export const metadata: Metadata = { title: "Importar processos · Vértice", robots: { index: false } };

/** Importação de processos divulgados por e-mail (D68): contrato, prévia e publicação. */
export default async function ImportarPage() {
  const admin = await requireSystemAdminPage("/admin/importar");
  const courseRows = await db
    .select({ code: courses.code, name: courses.name })
    .from(courses)
    .where(eq(courses.institutionId, admin.institutionId))
    .orderBy(asc(courses.code));

  return (
    <Shell className="pt-8">
      <Link href="/admin" className="text-sm font-semibold text-ink underline underline-offset-4 hover:decoration-2">
        Voltar à moderação
      </Link>
      <h1 className="mt-5 text-[1.75rem] leading-tight font-extrabold text-ink">Importar processos</h1>
      <p className="mt-3 max-w-prose text-ink-2">
        Publique os processos divulgados por e-mail. Os projetos importados ficam sem responsável até alguém
        reivindicá-los.
      </p>
      <div className="mt-10">
        <ImportForm templateCsv={buildTemplateCsv()} instructions={buildAiInstructions(courseRows)} />
      </div>
    </Shell>
  );
}
