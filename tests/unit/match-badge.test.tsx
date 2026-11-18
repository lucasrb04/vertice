import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MatchReasons } from "@/components/vitrine/match-badge";

describe("MatchReasons", () => {
  it("rótulo neutro, que não contradiz uma lista só de avisos", () => {
    const html = renderToStaticMarkup(
      <MatchReasons
        reasons={[{ type: "WARNING", text: "Voltado a outros cursos; confira no edital se o seu é aceito." }]}
      />,
    );
    expect(html).toContain('aria-label="Detalhes da compatibilidade"');
    expect(html).toContain("Atenção: </span>");
  });
});
