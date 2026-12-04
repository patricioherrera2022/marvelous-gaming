import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

export async function GET() {
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();

  try {
    const hasAdmin = isSupabaseConfigured();
    const hasPublic = Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

    if (!hasAdmin && !hasPublic) {
      return NextResponse.json(
        {
          ok: true,
          mode: "local",
          db_reachable: false,
          latency_ms: Date.now() - startedAt,
          timestamp,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const mode = hasAdmin ? "supabase-admin" : "supabase-public";
    const client = hasAdmin
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();

    const { error } = await client
      .from("store_settings")
      .select("id, updated_at")
      .limit(1);

    const latency_ms = Date.now() - startedAt;

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          mode,
          db_reachable: false,
          error: error.message,
          latency_ms,
          timestamp,
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        mode,
        db_reachable: true,
        latency_ms,
        timestamp,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        mode: isSupabaseConfigured() ? "supabase-admin" : "supabase-public",
        db_reachable: false,
        error: (error as Error).message,
        latency_ms: Date.now() - startedAt,
        timestamp,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
