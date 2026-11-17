import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Evidência do critério (b) da R2: no alto contraste, todo par de texto e fundo usado na interface tem razão
 * ≥ 7:1 (WCAG 1.4.6, AAA) e foco e bordas ≥ 3:1 (WCAG 1.4.11). Lê os tokens direto do globals.css.
 */
const css = readFileSync("src/app/globals.css", "utf8");

function block(selector: string, from = 0): string {
  const start = css.indexOf(`${selector} {`, from);
  if (start < 0) throw new Error(`bloco não encontrado: ${selector}`);
  const open = css.indexOf("{", start);
  return css.slice(open + 1, css.indexOf("}", open));
}

function declarations(body: string): Map<string, string> {
  const vars = new Map<string, string>();
  for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars.set(name, value.trim());
  return vars;
}

const base = declarations(block(":root"));
const highBody = block(':root[data-contrast="high"]');
// lastIndexOf: a primeira ocorrência da mídia é a da variante contrast-more, no topo do arquivo.
const mediaBody = block(':root:not([data-contrast="normal"])', css.lastIndexOf("@media (prefers-contrast: more)"));
const high = declarations(highBody);
const media = declarations(mediaBody);
const palette = new Map([...base, ...high]);

function resolve(name: string, vars = palette, seen: string[] = []): string {
  const value = vars.get(name);
  if (!value) throw new Error(`token sem valor: ${name}`);
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (!ref) return value;
  if (seen.includes(ref[1])) throw new Error(`referência circular: ${name}`);
  return resolve(ref[1], vars, [...seen, name]);
}

function luminance(token: string, vars: Map<string, string>): number {
  const hex = resolve(token, vars);
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${token} não é uma cor hex: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(fg: string, bg: string, vars = palette): number {
  const [a, b] = [luminance(fg, vars), luminance(bg, vars)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

const CATEGORIES = ["sci", "ext", "special", "pet", "junior", "lab", "other"];
const STONE_TEXT = [400, 500, 600, 700, 800, 900, 950].map((n) => `--stone-${n}`);

/** Pares [texto, fundo] que aparecem nos componentes. */
const TEXT_PAIRS: [string, string][] = [
  ...["--ground", "--surface", "--surface-2", "--fact", "--chip", "--ipe-soft", "--ipe-soft-hover"].flatMap(
    (bg): [string, string][] => [
      ["--ink", bg],
      ["--ink-2", bg],
      ["--ink-3", bg],
    ],
  ),
  ["--surface", "--ink"],
  ["--surface", "--stone-800"],
  ["--accent-foreground", "--accent"],
  ["--on-ipe", "--ipe"],
  ["--on-ipe", "--ipe-hover"],
  ["--rosa-ink", "--rosa-soft"],
  ["--money-ink", "--money-soft"],
  ["--urgent-ink", "--urgent-soft"],
  ["--danger-ink", "--danger-soft"],
  ["--danger-ink", "--danger-soft-hover"],
  ["--danger-ink", "--surface"],
  ["--verified", "--surface"],
  ["--stone-600", "--stone-100"],
  ...STONE_TEXT.flatMap((fg): [string, string][] => [
    [fg, "--ground"],
    [fg, "--surface"],
    [fg, "--stone-50"],
  ]),
  ...CATEGORIES.flatMap((c): [string, string][] => [
    [`--cat-${c}-ink`, `--cat-${c}-bg`],
    [`--cat-${c}-ink`, "--surface"],
  ]),
];

/** Elementos que não são texto, mas precisam ser vistos: foco, bordas, o amarelo dos botões. */
const NON_TEXT_PAIRS: [string, string][] = [
  ["--focus", "--ground"],
  ["--focus", "--surface"],
  ["--line", "--surface"],
  ["--line", "--ground"],
  ["--line-soft", "--surface"],
  ["--line-strong", "--surface"],
  ["--stone-200", "--surface"],
  ["--ipe", "--ground"],
  ["--accent", "--surface"],
  ["--ink", "--ground"],
];

describe("tokens do alto contraste", () => {
  it.each(TEXT_PAIRS)("texto %s sobre %s tem razão ≥ 7:1", (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(7);
  });

  it.each(NON_TEXT_PAIRS)("%s sobre %s tem razão ≥ 3:1", (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(3);
  });

  it("o bloco da mídia prefers-contrast é igual ao do botão", () => {
    expect(Object.fromEntries(media)).toEqual(Object.fromEntries(high));
  });

  it("os controles nativos usam o esquema escuro nos dois blocos", () => {
    expect(highBody).toMatch(/color-scheme:\s*dark;/);
    expect(mediaBody).toMatch(/color-scheme:\s*dark;/);
  });

  it("o foco sai da tinta e vai para o amarelo", () => {
    expect(resolve("--focus")).toBe(resolve("--ipe"));
  });
});

describe("tokens do modo normal", () => {
  it("o texto sobre o amarelo e as siglas das categorias seguem AA", () => {
    expect(ratio("--on-ipe", "--ipe", base)).toBeGreaterThanOrEqual(4.5);
    for (const c of CATEGORIES) expect(ratio(`--cat-${c}-ink`, `--cat-${c}-bg`, base)).toBeGreaterThanOrEqual(4.5);
  });
});
