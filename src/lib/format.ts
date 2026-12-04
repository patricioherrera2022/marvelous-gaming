export function formatARS(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export function getDiscountPercent(
  price: number,
  compareAt: number | null | undefined
): number | null {
  if (!compareAt || compareAt <= price || price <= 0) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export const CONDITION_LABELS: Record<string, string> = {
  NM: "Near Mint (NM)",
  LP: "Lightly Played (LP)",
  MP: "Moderately Played (MP)",
  HP: "Heavily Played (HP)",
  DMG: "Damaged (DMG)",
};

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  preparing: "Preparando",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  paid: "Pagado",
  failed: "Fallido",
  refunded: "Reembolsado",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  mercadopago: "Mercado Pago",
  transfer: "Transferencia Bancaria",
  cash: "Efectivo / Retiro",
};

export const LANGUAGE_LABELS: Record<string, string> = {
  EN: "Inglés (EN)",
  ES: "Español (ES)",
  JP: "Japonés (JP)",
  CN: "Chino (CN)",
};

export const CATALOG_LANGUAGES = [
  { id: "en" as const, code: "EN", label: "Inglés", shortLabel: "EN • Inglés" },
  { id: "ja" as const, code: "JP", label: "Japonés", shortLabel: "JP • Japonés" },
  { id: "zh-cn" as const, code: "CN", label: "Chino", shortLabel: "CN • Chino" },
];
