"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Globe, Loader2 } from "lucide-react";
import { ExpansionCard } from "./ExpansionCard";
import { CATALOG_LANGUAGES } from "@/lib/format";
import type { CatalogLanguage, TcgSeriesWithSets } from "@/types";

export function HomeExpansionsExplorer({
  series,
}: {
  series: TcgSeriesWithSets[];
}) {
  const [catalogLang, setCatalogLang] = useState<CatalogLanguage>("en");
  const [seriesCache, setSeriesCache] = useState<
    Partial<Record<CatalogLanguage, TcgSeriesWithSets[]>>
  >({ en: series });
  const [loadingLang, setLoadingLang] = useState(false);

  const currentSeries = seriesCache[catalogLang] || [];

  const nonEmptySeries = useMemo(
    () => currentSeries.filter((s) => s.sets.length > 0 && s.id !== "tcgp"),
    [currentSeries]
  );

  const defaultSeriesId =
    nonEmptySeries.find(
      (s) => s.id === "sv" || s.id === "ja__SV" || s.id === "cn__SV"
    )?.id ||
    nonEmptySeries[0]?.id ||
    "sv";

  const [selectedId, setSelectedId] = useState(defaultSeriesId);

  const activeSeries = useMemo(
    () => nonEmptySeries.find((s) => s.id === selectedId) || nonEmptySeries[0],
    [nonEmptySeries, selectedId]
  );

  const handleSelectLang = async (nextLang: CatalogLanguage) => {
    setCatalogLang(nextLang);
    if (seriesCache[nextLang]) {
      const cached = seriesCache[nextLang] || [];
      const first =
        cached.find(
          (s) => s.id === "sv" || s.id === "ja__SV" || s.id === "cn__SV"
        ) || cached[0];
      if (first) setSelectedId(first.id);
      return;
    }

    setLoadingLang(true);
    try {
      const res = await fetch(
        `/api/catalog/series?lang=${encodeURIComponent(nextLang)}`
      );
      const data = await res.json();
      const loaded: TcgSeriesWithSets[] = data.series || [];
      setSeriesCache((prev) => ({ ...prev, [nextLang]: loaded }));
      const first =
        loaded.find(
          (s) => s.id === "sv" || s.id === "ja__SV" || s.id === "cn__SV"
        ) || loaded[0];
      if (first) setSelectedId(first.id);
    } finally {
      setLoadingLang(false);
    }
  };

  return (
    <div>
      {/* Language Switcher */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400">
          <Globe className="h-3.5 w-3.5 text-crimson-500" />
          Idioma:
        </span>
        {CATALOG_LANGUAGES.map((lang) => {
          const active = catalogLang === lang.id;
          return (
            <button
              key={lang.id}
              onClick={() => handleSelectLang(lang.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                active
                  ? "bg-white text-obsidian-950 shadow"
                  : "border border-white/10 bg-obsidian-850 text-slate-300 hover:border-crimson-500/50 hover:text-white"
              }`}
            >
              {lang.shortLabel}
            </button>
          );
        })}
      </div>

      <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {nonEmptySeries.slice(0, 10).map((serie) => {
          const isActive = serie.id === activeSeries?.id;
          return (
            <button
              key={serie.id}
              onClick={() => setSelectedId(serie.id)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                isActive
                  ? "bg-crimson-scale text-white shadow-crimson"
                  : "border border-white/10 bg-obsidian-850 text-slate-300 hover:border-crimson-500/50 hover:text-white"
              }`}
            >
              {serie.name}
              <span className="ml-1.5 text-[11px] opacity-75">
                ({serie.sets.length})
              </span>
            </button>
          );
        })}
        <Link
          href={
            catalogLang === "en"
              ? "/expansiones"
              : `/expansiones?lang=${catalogLang}`
          }
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-crimson-500/40 bg-crimson-950/40 px-3.5 py-2 text-xs font-semibold text-crimson-300 transition hover:bg-crimson-900/50 sm:px-4 sm:text-sm"
        >
          Ver todas las Eras
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loadingLang ? (
        <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-obsidian-850 py-14 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-crimson-500" />
          Cargando expansiones...
        </div>
      ) : (
        activeSeries && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-4 lg:grid-cols-4">
            {activeSeries.sets.slice(0, 8).map((set) => (
              <ExpansionCard key={set.id} set={set} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
