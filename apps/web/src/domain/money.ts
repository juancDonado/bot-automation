/**
 * Money travels as a decimal string ("49.90") end to end, never as a float.
 * Same pattern the backend validates with.
 */
const MONEY_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

export function isMoney(value: string): boolean {
  return MONEY_PATTERN.test(value);
}
