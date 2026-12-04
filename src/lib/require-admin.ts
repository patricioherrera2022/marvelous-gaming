import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_PATH,
  verifyAdminSession,
  type AdminSessionPayload,
} from "@/lib/admin-auth";

export async function requireAdminApi(): Promise<NextResponse | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSession(token);
  if (!session) {
    return NextResponse.json(
      { error: "No autorizado" },
      {
        status: 401,
        headers: { "X-Robots-Tag": "noindex, nofollow, noarchive" },
      }
    );
  }
  return null;
}

export async function requireAdminPage(): Promise<AdminSessionPayload> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSession(token);
  if (!session) {
    redirect(`${ADMIN_PATH}/login`);
  }
  return session;
}
