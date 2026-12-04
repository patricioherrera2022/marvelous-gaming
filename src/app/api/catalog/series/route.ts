import { NextResponse } from "next/server";
import { getSeriesWithSetsAndCounts } from "@/lib/repository";
import { normalizeCatalogLang } from "@/lib/tcgdex";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const lang = normalizeCatalogLang(url.searchParams.get("lang"));
    const series = await getSeriesWithSetsAndCounts(lang);
    return NextResponse.json({ lang, series });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
