/**
 * Money travels as a decimal string ("49.90") end to end, never as a float.
 * Same pattern the backend validates with.
 */
const MONEY_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

export function isMoney(value: string): boolean {
  return MONEY_PATTERN.test(value);
}

/** `US$ 49,90`. Only for display. */
export function formatMoney(amount: string, currency: string): string {
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(Number(amount));
  } catch {
    // Unknown currency code: show it as written rather than fail the screen.
    return `${currency} ${amount}`;
  }
}
