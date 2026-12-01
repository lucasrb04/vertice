import { CsvError, parseCsvRecords } from "./csv";

export const IMPORT_MAX_BYTES = 1_000_000;
export const IMPORT_MAX_ROWS = 200;

export type RawRow = { line: number; values: Record<string, string> };

export type ReadFileResult = { ok: true; rows: RawRow[] } | { ok: false; message: string };

const fail = (message: string): ReadFileResult => ({ ok: false, message });

/**
 * Lê o CSV da importação pelo cabeçalho. Problemas que tornam o arquivo todo ilegível (tamanho, encoding,
 * separador, cabeçalho, colunas desalinhadas) voltam como uma mensagem só; o conteúdo de cada linha é validado
 * depois, linha a linha.
 */
export function readImportFile(
  text: string,
  opts: { bytes: number; knownColumns: readonly string[]; requiredColumns: readonly string[] },
): ReadFileResult {
  if (opts.bytes > IMPORT_MAX_BYTES) return fail("O arquivo passa de 1 MB.");
  // O TextDecoder do navegador/servidor troca bytes inválidos por U+FFFD: sinal de Windows-1252 ou similar.
  if (text.includes("�")) return fail("Salve o arquivo como CSV UTF-8.");

  let records: ReturnType<typeof parseCsvRecords>;
  try {
    records = parseCsvRecords(text);
  } catch (err) {
    if (err instanceof CsvError) return fail(err.message);
    throw err;
  }
  const isBlank = (fields: string[]) => fields.every((f) => f.trim() === "");
  const [headerRecord, ...dataRecords] = records.filter((r) => !isBlank(r.fields));
  if (!headerRecord) return fail("O arquivo não tem linhas de processos.");

  const header = headerRecord.fields.map((h) => h.trim());
  if (header.length === 1 && header[0].includes(";")) return fail("Use vírgula como separador.");

  const known = new Set(opts.knownColumns);
  const seen = new Set<string>();
  for (const name of header) {
    if (!known.has(name)) return fail(`Coluna desconhecida: ${name}.`);
    if (seen.has(name)) return fail(`Coluna repetida: ${name}.`);
    seen.add(name);
  }
  const missing = opts.requiredColumns.find((c) => !seen.has(c));
  if (missing) return fail(`Coluna obrigatória ausente: ${missing}.`);

  if (dataRecords.length === 0) return fail("O arquivo não tem linhas de processos.");
  if (dataRecords.length > IMPORT_MAX_ROWS) return fail("O arquivo passa de 200 linhas.");

  const rows: RawRow[] = [];
  for (const record of dataRecords) {
    if (record.fields.length !== header.length) {
      return fail(`Linha ${record.line}: número de colunas diferente do cabeçalho.`);
    }
    rows.push({ line: record.line, values: Object.fromEntries(header.map((name, i) => [name, record.fields[i]])) });
  }
  return { ok: true, rows };
}
