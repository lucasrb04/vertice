export class CsvError extends Error {}

export type CsvRecord = { line: number; fields: string[] };

/**
 * CSV RFC 4180 em um passe: vírgula separa, aspas duplas envolvem campos com vírgula, aspas ou quebra de linha
 * (`""` dentro delas é uma aspa). CRLF vira `\n` também dentro de aspas. `line` é a linha física em que o
 * registro começa (1 = primeira), para as mensagens apontarem a linha que o autor vê no editor.
 */
export function parseCsvRecords(input: string): CsvRecord[] {
  const text = (input.startsWith("﻿") ? input.slice(1) : input).replace(/\r\n?/g, "\n");
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = "";
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  let i = 0;

  const endField = () => {
    fields.push(field);
    field = "";
  };
  const endRecord = () => {
    endField();
    records.push({ line: recordLine, fields });
    fields = [];
  };

  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else {
        if (ch === "\n") line++;
        field += ch;
      }
      i++;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") endField();
    else if (ch === "\n") {
      endRecord();
      line++;
      recordLine = line;
    } else field += ch;
    i++;
  }

  if (quoted) throw new CsvError("Aspas não fechadas no arquivo.");
  // Sem conteúdo depois da última quebra de linha não há registro novo.
  if (field !== "" || fields.length > 0) endRecord();
  return records;
}

export function parseCsv(input: string): string[][] {
  return parseCsvRecords(input).map((r) => r.fields);
}
