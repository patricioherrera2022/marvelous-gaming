import { NextResponse } from "next/server";
import { searchAdminCards } from "@/lib/repository";
import { requireAdminApi } from "@/lib/require-admin";
import { normalizeCatalogLang } from "@/lib/tcgdex";

export async function GET(request: Request) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;
  try {
    const url = new URL(request.url);
    const setId = url.searchParams.get("setId") || undefined;
    const query = url.searchParams.get("q") || undefined;
    const lang = normalizeCatalogLang(url.searchParams.get("lang"));
    const statusFilter =
      (url.searchParams.get("status") as "all" | "active" | "inactive") || "all";

    const items = await searchAdminCards({ setId, query, statusFilter, lang });
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
