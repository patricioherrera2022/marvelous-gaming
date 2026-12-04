import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  isSupabaseConfigured,
} from "@/lib/supabase";
import { requireAdminApi } from "@/lib/require-admin";

const MAX_BYTES = 5 * 1024 * 1024; // 5MB

function detectImageFormat(
  buf: Buffer
): { ext: string; mime: string } | null {
  if (
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }
  if (
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
      buf.subarray(0, 6).toString("ascii") === "GIF89a")
  ) {
    return { ext: "gif", mime: "image/gif" };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No se recibió ningún archivo de imagen." },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "La imagen debe pesar entre 1 byte y 5 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      return NextResponse.json(
        { error: "La imagen debe pesar entre 1 byte y 5 MB." },
        { status: 400 }
      );
    }

    const detected = detectImageFormat(buffer);
    if (!detected) {
      return NextResponse.json(
        {
          error:
            "El archivo no es una imagen válida (solo JPG, PNG, WEBP o GIF).",
        },
        { status: 400 }
      );
    }

    const fileName = `${crypto.randomUUID()}.${detected.ext}`;

    if (isSupabaseConfigured()) {
      const supabase = createSupabaseAdminClient();
      const { error } = await supabase.storage
        .from("product-images")
        .upload(fileName, buffer, {
          contentType: detected.mime,
          upsert: false,
        });
      if (error) {
        return NextResponse.json(
          { error: `Error subiendo a Supabase Storage: ${error.message}` },
          { status: 500 }
        );
      }
      const { data } = supabase.storage
        .from("product-images")
        .getPublicUrl(fileName);
      return NextResponse.json({ url: data.publicUrl });
    }

    if (process.env.VERCEL) {
      return NextResponse.json(
        {
          error:
            "En Vercel la subida directa de archivos requiere conectar Supabase Storage. Mientras tanto podés pegar una URL de imagen.",
        },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    fs.writeFileSync(path.join(uploadDir, fileName), buffer);
    return NextResponse.json({ url: `/uploads/${fileName}` });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Error al subir imagen." },
      { status: 500 }
    );
  }
}
