import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  isEmailAllowed,
  signAdminSession,
} from "@/lib/admin-auth";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const { email, password } = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPassword = password || "";

    if (!cleanEmail || !cleanPassword) {
      return NextResponse.json(
        { error: "Ingresá tu email y contraseña." },
        { status: 400 }
      );
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const rateKeys = [`login:${ip}:${cleanEmail}`, `login-ip:${ip}`];
    const limitCheck = checkLoginRateLimit(rateKeys);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error:
            "Demasiados intentos fallidos. Esperá unos minutos e intentá de nuevo.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limitCheck.retryAfterSec) },
        }
      );
    }

    let authorized = isEmailAllowed(cleanEmail);
    let mode: "supabase" | "local" = "local";

    if (isSupabaseConfigured()) {
      if (!authorized) {
        try {
          const adminSb = createSupabaseAdminClient();
          const { data: adminRow } = await adminSb
            .from("admin_users")
            .select("email")
            .eq("email", cleanEmail)
            .maybeSingle();
          if (adminRow) authorized = true;
        } catch {
          // Ignore table lookup errors
        }
      }

      if (!authorized) {
        recordLoginFailure(rateKeys);
        return NextResponse.json(
          { error: "Credenciales inválidas." },
          { status: 401 }
        );
      }

      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPassword,
      });
      if (error) {
        recordLoginFailure(rateKeys);
        return NextResponse.json(
          { error: "Credenciales inválidas." },
          { status: 401 }
        );
      }
      mode = "supabase";
    } else {
      if (!authorized) {
        recordLoginFailure(rateKeys);
        return NextResponse.json(
          { error: "Credenciales inválidas." },
          { status: 401 }
        );
      }
      const expectedPassword =
        process.env.LOCAL_ADMIN_PASSWORD?.trim() ||
        (process.env.NODE_ENV === "production" ? "" : "marvelous2026");
      if (!expectedPassword || cleanPassword !== expectedPassword) {
        recordLoginFailure(rateKeys);
        return NextResponse.json(
          { error: "Credenciales inválidas." },
          { status: 401 }
        );
      }
    }

    clearLoginFailures(rateKeys);
    const token = await signAdminSession({ email: cleanEmail, mode });
    const response = NextResponse.json({
      ok: true,
      email: cleanEmail,
      mode,
    });

    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
