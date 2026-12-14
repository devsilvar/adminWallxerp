import { describe, it, expect } from 'vitest';

import {
  formatRawFxRate,
  getCurrencyLabel,
  getFxRowStatus,
  validateFxRateInput,
} from '@/utils/fx-currency.ts';

describe('fx-currency utilities', () => {
  it('returns known labels and falls back to code for unknown currencies', () => {
    expect(getCurrencyLabel('USD')).toBe('US Dollar');
    expect(getCurrencyLabel('NGN')).toBe('Nigerian Naira');
    expect(getCurrencyLabel('XYZ')).toBe('XYZ');
  });

  it('formats raw FX rates without currency symbols and returns em-dash for null', () => {
    expect(formatRawFxRate(null)).toBe('—');
    expect(formatRawFxRate(1, 6)).toBe('1.000000');
    expect(formatRawFxRate(1400.25)).toBe('1400.25');
  });

  it('derives row status and StatusPill tone accurately', () => {
    expect(
      getFxRowStatus({ currency: 'USD', apiRate: 1400, override: null, editable: true })
    ).toEqual({ label: 'LIVE', tone: 'success' });

    expect(
      getFxRowStatus({
        currency: 'USD',
        apiRate: 1400,
        override: { rate: 1600, enabled: true, updatedAt: '2026-12-14T10:00:00Z', updatedBy: 'a1' },
        editable: true,
      })
    ).toEqual({ label: 'OVERRIDDEN', tone: 'warning' });

    expect(
      getFxRowStatus({
        currency: 'USD',
        apiRate: 1400,
        override: { rate: 1600, enabled: false, updatedAt: '2026-12-14T10:00:00Z', updatedBy: 'a1' },
        editable: true,
      })
    ).toEqual({ label: 'DISABLED', tone: 'neutral' });
  });

  it('validates rate inputs identically to server rules', () => {
    expect(validateFxRateInput('1600')).toEqual({ valid: true, rate: 1600 });
    expect(validateFxRateInput('8.29')).toEqual({ valid: true, rate: 8.29 });
    expect(validateFxRateInput('1.123456')).toEqual({ valid: true, rate: 1.123456 });
    expect(validateFxRateInput('1000000')).toEqual({ valid: true, rate: 1_000_000 });

    expect(validateFxRateInput('')).toEqual({ valid: false, error: 'Enter an override rate.' });
    expect(validateFxRateInput('abc')).toEqual({
      valid: false,
      error: 'Rate must be a valid number.',
    });
    expect(validateFxRateInput('0')).toEqual({
      valid: false,
      error: 'Rate must be greater than 0.',
    });
    expect(validateFxRateInput('-5')).toEqual({
      valid: false,
      error: 'Rate must be greater than 0.',
    });
    expect(validateFxRateInput('1000000.01')).toEqual({
      valid: false,
      error: 'Rate cannot exceed 1,000,000.',
    });
    expect(validateFxRateInput('1.1234567')).toEqual({
      valid: false,
      error: 'Rate may have at most 6 decimal places.',
    });
  });
});
