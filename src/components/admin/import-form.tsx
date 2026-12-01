"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ConfirmSubmitDialog } from "@/components/projects/confirm-submit-dialog";
import { Button } from "@/components/ui/button";
import type { ImportReport } from "@/lib/import/service";
import { ImportReportTable, summaryText } from "./import-report";

type Published = Array<{ line: number; slug: string; title: string }>;
type Response = { ok: false; message: string } | { ok: true; report: ImportReport; published?: Published };

const UNEXPECTED = "Não foi possível enviar o arquivo. Tente de novo.";

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Envio, prévia e publicação da importação (D68). O servidor revalida o arquivo inteiro ao publicar. */
export function ImportForm({ templateCsv, instructions }: { templateCsv: string; instructions: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [published, setPublished] = useState<Published | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const publishButton = useRef<HTMLButtonElement>(null);
  // O arquivo escolhido agora: resposta de um envio anterior a uma troca de arquivo é descartada.
  const currentFile = useRef<File | null>(null);

  async function send(modo: "previa" | "publicar") {
    if (!file) return;
    const sent = file;
    setPending(true);
    setError(null);
    setStatus(modo === "previa" ? "Conferindo o arquivo…" : "Publicando…");
    try {
      const body = new FormData();
      body.set("modo", modo);
      body.set("arquivo", sent);
      const res = await fetch("/api/admin/importar", { method: "POST", body });
      const data: Response | null = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
      if (currentFile.current !== sent) return;
      if (res.status === 401) throw new Error("Sua sessão expirou. Entre de novo.");
      if (!data) throw new Error(UNEXPECTED);
      if (!data.ok) {
        setReport(null);
        setError(data.message);
        setStatus("");
        return;
      }
      setReport(data.report);
      setPublished(data.published ?? null);
      setStatus(
        data.published
          ? `${data.published.length === 1 ? "1 processo publicado" : `${data.published.length} processos publicados`}.`
          : summaryText(data.report),
      );
    } catch (err) {
      if (currentFile.current !== sent) return;
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : UNEXPECTED);
      setStatus("");
    } finally {
      setPending(false);
      setConfirming(false);
    }
  }

  const ready = report?.summary.ready ?? 0;

  return (
    <div className="space-y-10">
      <section aria-labelledby="contrato-titulo" className="space-y-3">
        <h2 id="contrato-titulo" className="font-heading text-xl font-semibold tracking-tight text-ink">
          Contrato da planilha
        </h2>
        <p className="max-w-prose text-ink-2">
          Entregue o modelo e as instruções à IA que lê os e-mails. Ela devolve um CSV com as mesmas colunas.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => download("modelo-importacao.csv", templateCsv, "text/csv;charset=utf-8")}
          >
            Baixar modelo (CSV)
          </Button>
          <Button
            variant="outline"
            onClick={() => download("instrucoes-ia.md", instructions, "text/markdown;charset=utf-8")}
          >
            Baixar instruções para a IA
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(instructions);
                setStatus("Instruções copiadas.");
              } catch {
                setStatus("Não foi possível copiar. Use “Baixar instruções para a IA”.");
              }
            }}
          >
            Copiar instruções
          </Button>
        </div>
      </section>

      <section aria-labelledby="arquivo-titulo" className="space-y-3">
        <h2 id="arquivo-titulo" className="font-heading text-xl font-semibold tracking-tight text-ink">
          Arquivo
        </h2>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send("previa");
          }}
        >
          <div className="min-w-0 space-y-1">
            <label htmlFor="import-file" className="block font-semibold text-ink">
              Planilha CSV
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,text/csv"
              className="block max-w-full text-sm text-ink file:mr-3 file:rounded-[10px] file:border file:border-line file:bg-surface file:px-3 file:py-2 file:font-semibold file:text-ink"
              onChange={(e) => {
                // Trocar de arquivo descarta a prévia do anterior: publicar sempre envia o arquivo escolhido agora.
                currentFile.current = e.target.files?.[0] ?? null;
                setFile(currentFile.current);
                setReport(null);
                setPublished(null);
                setError(null);
                setStatus("");
              }}
            />
          </div>
          <Button type="submit" variant="ink" disabled={!file || pending}>
            Conferir arquivo
          </Button>
        </form>
        <p role="status" aria-live="polite" className="text-sm text-ink-2">
          {status}
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-danger-ink/25 bg-danger-soft px-3 py-2 text-sm text-danger-ink"
          >
            {error}
          </p>
        )}
      </section>

      {report && (
        <section aria-labelledby="previa-titulo" className="space-y-4">
          <h2 id="previa-titulo" className="font-heading text-xl font-semibold tracking-tight text-ink">
            {published ? "Resultado" : "Prévia"}
          </h2>
          <p className="text-ink">{summaryText(report)}</p>
          {published && published.length > 0 && (
            <ul className="space-y-1">
              {published.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={`/processo/${p.slug}`}
                    className="font-semibold text-ink underline underline-offset-4 hover:decoration-2"
                  >
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ImportReportTable report={report} />
          {!published && (
            <Button ref={publishButton} disabled={ready === 0 || pending} onClick={() => setConfirming(true)}>
              {ready === 1 ? "Publicar 1 processo" : `Publicar ${ready} processos`}
            </Button>
          )}
        </section>
      )}

      {confirming && report && (
        <ConfirmSubmitDialog
          open
          title="Confirmar importação"
          description="Confira o que vai ficar público."
          items={[
            { label: "Processos", value: String(report.summary.ready) },
            { label: "Projetos", value: String(report.summary.projects) },
            { label: "Projetos novos", value: String(report.summary.newProjects) },
          ]}
          note="Os projetos ficam sem responsável e não há desfazer em lote; para retirar algo, use a moderação."
          confirmLabel="Confirmar e publicar"
          pending={pending}
          returnFocusTo={publishButton}
          onConfirm={() => void send("publicar")}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
