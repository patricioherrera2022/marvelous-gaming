import crypto from "node:crypto";

function getOrderTokenSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (secret && secret !== "cambia-este-secreto-por-uno-largo-y-aleatorio") {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  return "marvelous-gaming-dev-only-secret";
}

export function createOrderLookupToken(order: {
  id: string;
  order_number: string;
}): string | null {
  const secret = getOrderTokenSecret();
  if (!secret) return null;
  return crypto
    .createHmac("sha256", secret)
    .update(`order-lookup:${order.id}:${order.order_number}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyOrderLookupToken(
  order: { id: string; order_number: string },
  token: string
): boolean {
  const expected = createOrderLookupToken(order);
  if (!expected || !token) return false;
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(token.trim().toLowerCase(), "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
