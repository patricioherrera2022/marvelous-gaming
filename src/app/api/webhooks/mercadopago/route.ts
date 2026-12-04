import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { MercadoPagoConfig, Payment } from "mercadopago";
import { getOrderById, updateOrder } from "@/lib/repository";

function verifyMercadoPagoSignature(
  request: Request,
  dataId: string | null
): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return process.env.NODE_ENV !== "production";
  }

  const signatureHeader = request.headers.get("x-signature") || "";
  const requestId = request.headers.get("x-request-id") || "";

  let ts = "";
  let v1 = "";
  for (const part of signatureHeader.split(",")) {
    const [k, v] = part.split("=", 2).map((s) => s.trim());
    if (k === "ts") ts = v || "";
    if (k === "v1") v1 = v || "";
  }
  if (!ts || !v1) return false;

  const manifestParts: string[] = [];
  if (dataId) manifestParts.push(`id:${String(dataId).toLowerCase()};`);
  if (requestId) manifestParts.push(`request-id:${requestId};`);
  manifestParts.push(`ts:${ts};`);

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(manifestParts.join(""))
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const receivedBuf = Buffer.from(v1.toLowerCase(), "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const url = new URL(request.url);
    const topic =
      body?.type ||
      url.searchParams.get("topic") ||
      url.searchParams.get("type");
    const queryDataId =
      url.searchParams.get("data.id") || url.searchParams.get("id");
    const dataId = queryDataId || body?.data?.id;

    if (
      !verifyMercadoPagoSignature(
        request,
        queryDataId || (dataId ? String(dataId) : null)
      )
    ) {
      return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
    }

    const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    if (topic === "payment" && dataId && mpToken) {
      const mpClient = new MercadoPagoConfig({ accessToken: mpToken });
      const paymentClient = new Payment(mpClient);
      const payment = await paymentClient.get({ id: String(dataId) });

      if (payment.external_reference) {
        const order = await getOrderById(payment.external_reference);
        if (!order) {
          return NextResponse.json({ received: true });
        }

        const isApproved = payment.status === "approved";
        const isRejected =
          payment.status === "rejected" || payment.status === "cancelled";

        if (isApproved) {
          const paidAmount = Number(payment.transaction_amount ?? 0);
          const validCurrency =
            !payment.currency_id || payment.currency_id === "ARS";
          if (!validCurrency || paidAmount < Number(order.total_ars) - 0.01) {
            return NextResponse.json(
              { error: "Monto o moneda no coinciden" },
              { status: 400 }
            );
          }
        } else if (order.payment_status === "paid") {
          return NextResponse.json({ received: true });
        }

        await updateOrder(order.id, {
          mp_payment_id: String(payment.id || dataId),
          payment_status: isApproved
            ? "paid"
            : isRejected
            ? "failed"
            : "pending",
          order_status: isApproved ? "confirmed" : undefined,
        });
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    );
  }
}
