import { HandHeart } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { after } from "next/server";
import { Shell } from "@/components/layout/shell";
import { AutoSubmit } from "@/components/vitrine/auto-submit";
import { CorrectionNotice } from "@/components/vitrine/correction-notice";
import { EmptyResults } from "@/components/vitrine/empty-results";
import { ExploreInvite } from "@/components/vitrine/explore-invite";
import { FilterSheetProvider, FilterSheetTrigger } from "@/components/vitrine/filter-sheet";
import { activeChips, Filters } from "@/components/vitrine/filters";
import { OpportunityCard } from "@/components/vitrine/opportunity-card";
import { Pagination } from "@/components/vitrine/pagination";
import { PublishTip } from "@/components/vitrine/publish-tip";
import { SearchBox } from "@/components/vitrine/search-box";
import { SituationTabs } from "@/components/vitrine/situation-tabs";
import { SortSelect } from "@/components/vitrine/sort-select";
import { getViewerMatchStudent } from "@/lib/matching/load";
import { PUBLISH_TIP_COOKIE } from "@/lib/public/publish-tip";
import { listFilterOptions, searchOpportunities } from "@/lib/public/queries";
import { defaultSort, parseVitrineParams, type VitrineSort, vitrineHref } from "@/lib/public/search-params";
import { viewerSavedIds } from "@/lib/saved/viewer";
import { recordZeroResult, shouldLogZeroResult } from "@/lib/search/zero-results";
import { getDefaultInstitution } from "@/lib/tenant";

// Prazos e contagens mudam com o relógio: nunca pré-renderizar.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Vértice — processos seletivos da UNIFEI" };

const FORM_ID = "filtros-processos";

const SORT_LABELS: Record<VitrineSort, string> = {
  relevance: "Relevância",
  recent: "Mais recentes",
  deadline: "Prazo mais próximo",
  popular: "Mais procurados",
  match: "Maior compatibilidade",
};

const SORT_SUMMARY: Record<VitrineSort, string> = {
  relevance: "mais relevantes primeiro",
  recent: "mais recentes primeiro",
  deadline: "prazo mais próximo primeiro",
  popular: "mais procurados primeiro",
  match: "mais compatíveis primeiro",
};

/**
 * A página inicial é a lista de processos (D51): painel de filtros, abas de situação e cards. Sem filtros,
 * todos os abertos, do último publicado para o mais antigo. Os encerrados ficam em "Explorar todos", com o convite
 * no fim da lista de abertos (D70).
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseVitrineParams(await searchParams);
  const [institution, student] = await Promise.all([getDefaultInstitution(), getViewerMatchStudent()]);
  const [result, options, cookieStore] = await Promise.all([
    searchOpportunities(institution.id, params, new Date(), { student }),
    listFilterOptions(institution.id),
    cookies(),
  ]);
  const { items, total, page, pageCount, correction, situationCounts, categoryCounts, closedPreview } = result;
  const savedIds = await viewerSavedIds(items.map((card) => card.id));

  // Agregado por termo e dia, sem usuário nem IP; a página não espera a gravação.
  if (shouldLogZeroResult(params, total)) {
    after(async () => {
      try {
        await recordZeroResult(institution.id, params.q);
      } catch (error) {
        // Erros do Drizzle trazem os parâmetros (o termo): registra só o código do Postgres.
        const code = (error as { cause?: { code?: string } } | null)?.cause?.code;
        console.error("[busca] falha ao registrar busca sem resultado", code ?? "");
      }
    });
  }

  // "Maior compatibilidade" só para quem tem perfil (D61); sem perfil, `sort=match` vale o padrão.
  const sortOptions: VitrineSort[] = [
    ...(params.q ? (["relevance"] as const) : []),
    "recent",
    "deadline",
    "popular",
    ...(student ? (["match"] as const) : []),
  ];
  const sortValue =
    (params.sort === "relevance" && !params.q) || (params.sort === "match" && !student)
      ? defaultSort(params.q)
      : params.sort;
  // O padrão vai como valor vazio: assim, buscar a partir de uma lista sem `q` cai em "Relevância".
  const sortParam = (s: VitrineSort) => (s === defaultSort(params.q) ? "" : s);

  const chips = activeChips(params, options);
  const filterCount = chips.filter((c) => c.key !== "q").length;
  const exploring = params.situation === "todos";
  const narrowed = chips.length > 0 || !!params.situation;
  // "Abertos e anteriores" só quando há anteriores; sem eles, "Explorar todos" é a lista de abertos.
  const showsClosed = exploring && situationCounts.closed > 0;
  const headline =
    showsClosed && total > 1
      ? `${total} processos, abertos e anteriores`
      : narrowed
        ? `${total} ${total === 1 ? "processo encontrado" : "processos encontrados"}`
        : `${total} ${total === 1 ? "processo aberto" : "processos abertos"}`;
  // Quantos a busca e os filtros dariam sem a aba: em "Explorar todos", abertos e encerrados.
  const untabbed = situationCounts.open + (exploring ? situationCounts.closed : 0);
  const emptyKind =
    untabbed === 0 && chips.length === 0 ? "none" : params.situation && untabbed > 0 ? "tab" : "filtered";
  // Convite aos encerrados (D70): fora de "Explorar todos", no fim da última página ou abaixo do estado vazio.
  const invite =
    !exploring && situationCounts.closed > 0 && (items.length === 0 || page === pageCount) ? (
      <ExploreInvite
        href={vitrineHref(params, { situation: "todos" })}
        preview={closedPreview}
        closed={situationCounts.closed}
        closedProjects={situationCounts.closedProjects}
        narrowed={chips.length > 0}
      />
    ) : null;
  const selectedTags = params.tags.map((slug) => options.tags.find((t) => t.slug === slug)?.name ?? slug);
  const showTip = cookieStore.get(PUBLISH_TIP_COOKIE)?.value !== "0";

  return (
    <Shell className="mt-5 sm:mt-6">
      <form id={FORM_ID} method="get" action="/">
        <AutoSubmit formId={FORM_ID} />
        {/* Filtros e ordenação preservam a escolha de buscar exatamente; o AutoSubmit a descarta ao mudar `q`. */}
        {params.exact ? <input type="hidden" name="corrigir" value="0" /> : null}
        {params.situation ? <input type="hidden" name="situacao" value={params.situation} /> : null}
        <FilterSheetProvider>
          <div className="grid items-start gap-5 min-[1100px]:grid-cols-[340px_minmax(0,1fr)] min-[1100px]:gap-7">
            <Filters params={params} options={options} categoryCounts={categoryCounts} total={total} />

            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-[18px]">
              {showTip && <PublishTip />}
              <SearchBox embedded autoFocusShortcut defaultValue={params.q} />

              {/* As abas têm a linha toda: com "Explorar todos" (D70) não cabem ao lado da ordenação. */}
              <SituationTabs params={params} counts={situationCounts} />

              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[1.02rem] text-ink-2">
                  <h1 className="text-[1.15rem] font-bold text-ink">{headline}</h1>
                  {total > 0 && <p>· {SORT_SUMMARY[sortValue]}</p>}
                </div>
                <div className="flex min-w-0 items-center gap-2.5 max-sm:w-full">
                  <FilterSheetTrigger activeCount={filterCount} />
                  <label htmlFor="ordenacao" className="text-[0.95rem] whitespace-nowrap text-ink-2 max-sm:sr-only">
                    Ordenar por
                  </label>
                  <SortSelect
                    value={sortParam(sortValue)}
                    options={sortOptions.map((s) => ({ value: sortParam(s), label: SORT_LABELS[s] }))}
                  />
                </div>
              </div>

              {showsClosed && (
                <p className="flex items-start gap-2.5 rounded-2xl bg-surface px-4 py-3 text-ink-2 shadow-card">
                  <HandHeart aria-hidden className="mt-0.5 size-5 shrink-0 text-ink" />
                  Muitos projetos aceitam voluntários fora do período de seleção. Nos encerrados, abra o processo e fale
                  com a equipe do projeto.
                </p>
              )}
              {correction ? <CorrectionNotice params={params} correction={correction} /> : null}
              {items.length === 0 ? (
                <>
                  <EmptyResults
                    kind={emptyKind}
                    allHref={vitrineHref(params, { situation: "" })}
                    hasClosed={!!invite}
                  />
                  {invite}
                </>
              ) : (
                <>
                  <h2 className="sr-only">Resultados</h2>
                  <ul className="grid gap-3.5">
                    {items.map((card) => (
                      <li key={card.slug} className="min-w-0">
                        <OpportunityCard
                          card={card}
                          q={params.q}
                          selectedTags={selectedTags}
                          save={savedIds ? { saved: savedIds.has(card.id) } : undefined}
                        />
                      </li>
                    ))}
                  </ul>
                  {pageCount > 1 && (
                    <div className="mt-4">
                      <Pagination params={params} page={page} pageCount={pageCount} />
                    </div>
                  )}
                  {invite}
                </>
              )}
            </div>
          </div>
        </FilterSheetProvider>
      </form>
    </Shell>
  );
}
