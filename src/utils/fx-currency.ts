import type { Tone } from '@/pages/admin/shared/StatusPill.tsx';
import type { FxAdminRow } from '@/services/fx-admin.service.ts';

export const MAX_FX_RATE = 1_000_000;
export const MAX_FX_DECIMALS = 6;
export const FX_CACHE_NOTICE =
  'Overrides replace live rates for all users on their next rate refresh (clients cache for up to 6 hours).';
export const FX_UNAVAILABLE_WARNING =
  'Live rate unavailable — override (if any) still applies';

const CURRENCY_LABELS: Record<string, string> = {
  NGN: 'Nigerian Naira',
  USD: 'US Dollar',
  GBP: 'British Pound',
  EUR: 'Euro',
  CAD: 'Canadian Dollar',
  GHS: 'Ghanaian Cedi',
  KES: 'Kenyan Shilling',
  ZAR: 'South African Rand',
  EGP: 'Egyptian Pound',
  TZS: 'Tanzanian Shilling',
};

export type FxRowStatus = 'LIVE' | 'OVERRIDDEN' | 'DISABLED';

export type FxRateValidationResult =
  | { valid: true; rate: number }
  | { valid: false; error: string };

/**
 * Returns the human-readable currency name, falling back to the currency code.
 */
export function getCurrencyLabel(code: string): string {
  return CURRENCY_LABELS[code] ?? code;
}

/**
 * Formats a raw NGN-per-unit FX rate without currency conversion or Naira symbols.
 */
export function formatRawFxRate(rate: number | null, fixedDecimals?: number): string {
  if (rate === null || !Number.isFinite(rate)) {
    return '—';
  }
  if (fixedDecimals !== undefined) {
    return rate.toFixed(fixedDecimals);
  }
  return Number(rate.toFixed(MAX_FX_DECIMALS)).toString();
}

/**
 * Derives display status and StatusPill tone from an admin FX row.
 */
export function getFxRowStatus(row: FxAdminRow): { label: FxRowStatus; tone: Tone } {
  if (!row.override) {
    return { label: 'LIVE', tone: 'success' };
  }
  if (row.override.enabled) {
    return { label: 'OVERRIDDEN', tone: 'warning' };
  }
  return { label: 'DISABLED', tone: 'neutral' };
}

/**
 * Validates a user-entered override rate string against server boundary rules.
 */
export function validateFxRateInput(raw: string): FxRateValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter an override rate.' };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { valid: false, error: 'Rate must be a valid number.' };
  }
  if (parsed <= 0) {
    return { valid: false, error: 'Rate must be greater than 0.' };
  }
  if (parsed > MAX_FX_RATE) {
    return { valid: false, error: 'Rate cannot exceed 1,000,000.' };
  }
  if (Number(parsed.toFixed(MAX_FX_DECIMALS)) !== parsed) {
    return { valid: false, error: 'Rate may have at most 6 decimal places.' };
  }

  return { valid: true, rate: parsed };
}
