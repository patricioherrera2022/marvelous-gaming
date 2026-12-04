import type {
  CardLanguage,
  CatalogLanguage,
  TcgCard,
  TcgSeriesWithSets,
  TcgSet,
} from "@/types";

const TCGDEX_API_ROOT = "https://api.tcgdex.net/v2";

export const SUPPORTED_CATALOG_LANGS: CatalogLanguage[] = ["en", "ja", "zh-cn"];

export function normalizeCatalogLang(input?: string | null): CatalogLanguage {
  const val = (input || "").trim().toLowerCase();
  if (val === "ja" || val === "jp") return "ja";
  if (val === "zh-cn" || val === "cn" || val === "zh") return "zh-cn";
  return "en";
}

export function toCatalogId(lang: CatalogLanguage, rawId: string): string {
  if (lang === "ja") return rawId.startsWith("ja__") ? rawId : `ja__${rawId}`;
  if (lang === "zh-cn")
    return rawId.startsWith("cn__") ? rawId : `cn__${rawId}`;
  return rawId;
}

export function parseCatalogId(id: string): {
  lang: CatalogLanguage;
  rawId: string;
} {
  if (id.startsWith("ja__")) {
    return { lang: "ja", rawId: id.slice(4) };
  }
  if (id.startsWith("cn__")) {
    return { lang: "zh-cn", rawId: id.slice(4) };
  }
  return { lang: "en", rawId: id };
}

export function catalogLangToCardLanguage(lang: CatalogLanguage): CardLanguage {
  if (lang === "ja") return "JP";
  if (lang === "zh-cn") return "CN";
  return "EN";
}

export function displaySetCode(setId: string): string {
  return parseCatalogId(setId).rawId;
}

export const SERIES_ORDER = [
  "me",
  "sv",
  "swsh",
  "sm",
  "xy",
  "bw",
  "col",
  "hgss",
  "pl",
  "dp",
  "ex",
  "ecard",
  "lc",
  "neo",
  "gym",
  "base",
  "pop",
  "mc",
  "tk",
  "misc",
  "tcgp",
];

const SERIES_ORDER_JA = [
  "M",
  "SV",
  "S",
  "SM",
  "XYb",
  "XY",
  "BW",
  "L",
  "PCG",
  "ADV",
  "e",
  "web",
  "VS",
  "neo",
  "PMCG",
];

const SERIES_ORDER_CN = ["SV", "S", "SM"];

function getSeriesOrderForLang(lang: CatalogLanguage): string[] {
  if (lang === "ja") return SERIES_ORDER_JA;
  if (lang === "zh-cn") return SERIES_ORDER_CN;
  return SERIES_ORDER;
}

export function formatSetLogo(logo?: string | null): string | null {
  if (!logo) return null;
  if (logo.endsWith(".webp") || logo.endsWith(".png")) return logo;
  return `${logo}.webp`;
}

export function formatSetSymbol(symbol?: string | null): string | null {
  if (!symbol) return null;
  if (symbol.endsWith(".webp") || symbol.endsWith(".png")) return symbol;
  return `${symbol}.webp`;
}

export function formatCardImage(
  imageBase?: string | null,
  quality: "low" | "high" = "low"
): string | null {
  if (!imageBase) return null;
  if (imageBase.endsWith(".webp") || imageBase.endsWith(".png")) {
    return imageBase;
  }
  return `${imageBase}/${quality}.webp`;
}

interface RawSerieBrief {
  id: string;
  name: string;
  logo?: string;
}

interface RawSetBrief {
  id: string;
  name: string;
  logo?: string;
  symbol?: string;
  cardCount?: {
    official?: number;
    total?: number;
  };
}

interface RawSerieDetail extends RawSerieBrief {
  sets?: RawSetBrief[];
}

interface RawSetDetail {
  id: string;
  name: string;
  logo?: string;
  symbol?: string;
  releaseDate?: string;
  serie?: { id: string; name: string };
  cardCount?: { official?: number; total?: number };
  cards?: Array<{
    id: string;
    localId: string;
    name: string;
    image?: string;
  }>;
}

interface RawCardDetail {
  id: string;
  localId: string;
  name: string;
  image?: string;
  rarity?: string;
  category?: string;
  hp?: number;
  types?: string[];
  illustrator?: string;
  variants?: Record<string, boolean>;
  set?: {
    id: string;
    name: string;
    logo?: string;
    symbol?: string;
  };
}

const cachedSeriesByLang = new Map<
  CatalogLanguage,
  { data: TcgSeriesWithSets[]; expiresAt: number }
>();

const setCache = new Map<
  string,
  { set: TcgSet; cards: TcgCard[]; expiresAt: number }
>();

export function clearTcgdexMemoryCache() {
  cachedSeriesByLang.clear();
  setCache.clear();
}

async function fetchTcgdex<T>(
  endpoint: string,
  lang: CatalogLanguage = "en"
): Promise<T> {
  const res = await fetch(`${TCGDEX_API_ROOT}/${lang}${endpoint}`, {
    next: { revalidate: 3600 },
  });
  if (!res.ok) {
    throw new Error(`TCGdex (${lang}) error ${res.status} on ${endpoint}`);
  }
  return res.json() as Promise<T>;
}

export async function getAllSeriesWithSets(
  lang: CatalogLanguage = "en"
): Promise<TcgSeriesWithSets[]> {
  const cached = cachedSeriesByLang.get(lang);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const seriesList = await fetchTcgdex<RawSerieBrief[]>("/series", lang);
  const details = await Promise.all(
    seriesList.map((s) =>
      fetchTcgdex<RawSerieDetail>(
        `/series/${encodeURIComponent(s.id)}`,
        lang
      ).catch(() => ({ ...s, sets: [] }) as RawSerieDetail)
    )
  );

  const orderList = getSeriesOrderForLang(lang);

  const normalized: TcgSeriesWithSets[] = details.map((serie) => {
    const orderIdx = orderList.indexOf(serie.id);
    const catalogSeriesId = toCatalogId(lang, serie.id);
    const sets: TcgSet[] = (serie.sets || [])
      .map((st) => ({
        id: toCatalogId(lang, st.id),
        series_id: catalogSeriesId,
        series_name: serie.name,
        name: st.name,
        logo_url: formatSetLogo(st.logo),
        symbol_url: formatSetSymbol(st.symbol),
        release_date: null,
        official_count: st.cardCount?.official ?? 0,
        total_count: st.cardCount?.total ?? 0,
        catalog_lang: lang,
      }))
      .reverse();

    return {
      id: catalogSeriesId,
      name: serie.name,
      logo_url: formatSetLogo(serie.logo),
      sort_order: orderIdx === -1 ? 999 : orderIdx,
      catalog_lang: lang,
      sets,
    };
  });

  normalized.sort((a, b) => a.sort_order - b.sort_order);

  cachedSeriesByLang.set(lang, {
    data: normalized,
    expiresAt: Date.now() + 1000 * 60 * 30,
  });
  return normalized;
}

export async function getSetWithCards(
  setId: string
): Promise<{ set: TcgSet; cards: TcgCard[] } | null> {
  const { lang, rawId } = parseCatalogId(setId);
  const canonicalSetId = toCatalogId(lang, rawId);

  const existing = setCache.get(canonicalSetId);
  if (existing && existing.expiresAt > Date.now()) {
    return { set: existing.set, cards: existing.cards };
  }

  try {
    const raw = await fetchTcgdex<RawSetDetail>(
      `/sets/${encodeURIComponent(rawId)}`,
      lang
    );
    const catalogSeriesId = toCatalogId(lang, raw.serie?.id || "misc");
    const set: TcgSet = {
      id: toCatalogId(lang, raw.id),
      series_id: catalogSeriesId,
      series_name: raw.serie?.name || "Expansión",
      name: raw.name,
      logo_url: formatSetLogo(raw.logo),
      symbol_url: formatSetSymbol(raw.symbol),
      release_date: raw.releaseDate || null,
      official_count: raw.cardCount?.official ?? 0,
      total_count: raw.cardCount?.total ?? 0,
      catalog_lang: lang,
    };

    const cards: TcgCard[] = (raw.cards || []).map((c) => ({
      id: toCatalogId(lang, c.id),
      set_id: set.id,
      set_name: raw.name,
      set_symbol_url: set.symbol_url,
      set_logo_url: set.logo_url,
      local_id: String(c.localId || ""),
      name: c.name,
      image_base: c.image || null,
      catalog_lang: lang,
    }));

    setCache.set(canonicalSetId, {
      set,
      cards,
      expiresAt: Date.now() + 1000 * 60 * 30,
    });
    return { set, cards };
  } catch {
    return null;
  }
}

export async function getCardDetail(cardId: string): Promise<TcgCard | null> {
  const { lang, rawId } = parseCatalogId(cardId);
  try {
    const raw = await fetchTcgdex<RawCardDetail>(
      `/cards/${encodeURIComponent(rawId)}`,
      lang
    );
    const rawSetId = raw.set?.id || rawId.split("-")[0] || "";
    return {
      id: toCatalogId(lang, raw.id),
      set_id: toCatalogId(lang, rawSetId),
      set_name: raw.set?.name || "",
      set_logo_url: formatSetLogo(raw.set?.logo),
      set_symbol_url: formatSetSymbol(raw.set?.symbol),
      local_id: String(raw.localId || ""),
      name: raw.name,
      image_base: raw.image || null,
      rarity: raw.rarity || null,
      category: raw.category || null,
      hp: typeof raw.hp === "number" ? raw.hp : null,
      types: Array.isArray(raw.types) ? raw.types : [],
      illustrator: raw.illustrator || null,
      variants: raw.variants || {},
      catalog_lang: lang,
    };
  } catch {
    return null;
  }
}

export async function searchCardsFromApi(
  query: string,
  limit = 60,
  lang: CatalogLanguage = "en"
): Promise<TcgCard[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const raw = await fetchTcgdex<
      Array<{ id: string; localId: string; name: string; image?: string }>
    >(`/cards?name=${encodeURIComponent(trimmed)}`, lang);

    return (raw || []).slice(0, limit).map((c) => {
      const rawSetId = c.id.includes("-") ? c.id.split("-")[0] : "";
      return {
        id: toCatalogId(lang, c.id),
        set_id: toCatalogId(lang, rawSetId),
        local_id: String(c.localId || ""),
        name: c.name,
        image_base: c.image || null,
        catalog_lang: lang,
      };
    });
  } catch {
    return [];
  }
}
