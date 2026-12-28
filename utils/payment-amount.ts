export const MAX_PAYMENT_AMOUNT = 99999.99

export function parsePaymentAmount(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.')
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(normalized)) return null
  const value = Number(normalized)
  if (!Number.isFinite(value) || value <= 0 || value > MAX_PAYMENT_AMOUNT) return null
  return value
}
