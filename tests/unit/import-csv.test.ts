import { describe, expect, it } from "vitest";
import { CsvError, parseCsv } from "@/lib/import/csv";
import { readImportFile } from "@/lib/import/read-file";

describe("parseCsv", () => {
  it("separa campos e linhas simples", () => {
    expect(parseCsv("a,b,c\n1,2,3")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
  });

  it("aceita vírgula, aspas escapadas e quebra de linha dentro de aspas", () => {
    expect(parseCsv('a,b\n"x, y","diz ""oi""\nnova linha"')).toEqual([
      ["a", "b"],
      ["x, y", 'diz "oi"\nnova linha'],
    ]);
  });

  it("trata CRLF como fim de linha e preserva CRLF dentro de aspas como \\n", () => {
    expect(parseCsv('a,b\r\n1,"x\r\ny"\r\n')).toEqual([
      ["a", "b"],
      ["1", "x\ny"],
    ]);
  });

  it("remove o BOM inicial", () => {
    expect(parseCsv("﻿a,b\n1,2")[0]).toEqual(["a", "b"]);
  });

  it("mantém campos vazios", () => {
    expect(parseCsv("a,,c\n,,")).toEqual([
      ["a", "", "c"],
      ["", "", ""],
    ]);
  });

  it("aspas não fechadas lançam CsvError", () => {
    expect(() => parseCsv('a,b\n"aberto,2')).toThrow(CsvError);
  });
});

const KNOWN = ["projeto_nome", "processo_titulo", "processo_prazo", "origem_assunto"];
const REQUIRED = ["projeto_nome", "processo_titulo", "processo_prazo"];
const read = (text: string, bytes = text.length) =>
  readImportFile(text, { bytes, knownColumns: KNOWN, requiredColumns: REQUIRED });

describe("readImportFile", () => {
  it("lê linhas pelo cabeçalho, em qualquer ordem e com espaços em volta dos nomes", () => {
    const result = read(" processo_prazo ,projeto_nome,processo_titulo\n11/03/2027,PET,Seleção\n");
    expect(result).toEqual({
      ok: true,
      rows: [{ line: 2, values: { processo_prazo: "11/03/2027", projeto_nome: "PET", processo_titulo: "Seleção" } }],
    });
  });

  it("ignora linhas totalmente vazias sem mudar o número das seguintes", () => {
    const result = read("projeto_nome,processo_titulo,processo_prazo\n\nA,T,D\n , , \nB,U,E\n\n");
    expect(result.ok && result.rows.map((r) => [r.line, r.values.projeto_nome])).toEqual([
      [3, "A"],
      [5, "B"],
    ]);
  });

  it("conta a linha física quando um campo tem quebra de linha", () => {
    const result = read('projeto_nome,processo_titulo,processo_prazo\nA,"T\ncontinua",D\nB,U,E');
    expect(result.ok && result.rows.map((r) => r.line)).toEqual([2, 4]);
  });

  it("coluna desconhecida é erro de arquivo", () => {
    expect(read("projeto_nome,processo_titulo,processo_prazo,foo\nA,T,D,x")).toEqual({
      ok: false,
      message: "Coluna desconhecida: foo.",
    });
  });

  it("coluna obrigatória ausente é erro de arquivo", () => {
    expect(read("projeto_nome,processo_titulo\nA,T")).toEqual({
      ok: false,
      message: "Coluna obrigatória ausente: processo_prazo.",
    });
  });

  it("coluna repetida é erro de arquivo", () => {
    expect(read("projeto_nome,processo_titulo,processo_prazo,projeto_nome\nA,T,D,B")).toEqual({
      ok: false,
      message: "Coluna repetida: projeto_nome.",
    });
  });

  it("cabeçalho separado por ponto e vírgula pede vírgula", () => {
    expect(read("projeto_nome;processo_titulo;processo_prazo\nA;T;D")).toEqual({
      ok: false,
      message: "Use vírgula como separador.",
    });
  });

  it("\uFFFD no conteúdo é texto como outro qualquer (o encoding é conferido na decodificação)", () => {
    const result = read("projeto_nome,processo_titulo,processo_prazo\nForma\uFFFDo,T,D");
    expect(result.ok && result.rows[0].values.projeto_nome).toBe("Forma\uFFFDo");
  });

  it("recusa arquivo acima de 1 MB", () => {
    expect(read("projeto_nome,processo_titulo,processo_prazo\nA,T,D", 1_000_001)).toEqual({
      ok: false,
      message: "O arquivo passa de 1 MB.",
    });
  });

  it("recusa mais de 200 linhas de dados", () => {
    const text = `projeto_nome,processo_titulo,processo_prazo\n${"A,T,D\n".repeat(201)}`;
    expect(read(text)).toEqual({ ok: false, message: "O arquivo passa de 200 linhas." });
    expect(read(`projeto_nome,processo_titulo,processo_prazo\n${"A,T,D\n".repeat(200)}`).ok).toBe(true);
  });

  it("linha com número de colunas diferente do cabeçalho é erro de arquivo", () => {
    expect(read("projeto_nome,processo_titulo,processo_prazo\nA,T,D\nA,T")).toEqual({
      ok: false,
      message: "Linha 3: número de colunas diferente do cabeçalho.",
    });
  });

  it("arquivo só com cabeçalho não tem processos", () => {
    expect(read("projeto_nome,processo_titulo,processo_prazo\n")).toEqual({
      ok: false,
      message: "O arquivo não tem linhas de processos.",
    });
  });

  it("arquivo vazio não tem processos", () => {
    expect(read("")).toEqual({ ok: false, message: "O arquivo não tem linhas de processos." });
  });

  it("aspas não fechadas viram erro de arquivo", () => {
    expect(read('projeto_nome,processo_titulo,processo_prazo\n"A,T,D')).toEqual({
      ok: false,
      message: "Aspas não fechadas no arquivo.",
    });
  });
});
