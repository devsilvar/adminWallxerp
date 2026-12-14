import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

import { getErrorMessage } from '@/lib/axios.ts';
import {
  clearAdminFxOverride,
  fetchAdminFxRates,
  saveAdminFxOverride,
  type FxAdminRow,
} from '@/services/fx-admin.service.ts';
import { validateFxRateInput } from '@/utils/fx-currency.ts';

type DraftMap = Record<string, string>;
type ErrorMap = Record<string, string | undefined>;

export type UseAdminCurrencyResult = {
  rows: FxAdminRow[];
  drafts: DraftMap;
  validationErrors: ErrorMap;
  isLoading: boolean;
  loadError: string | null;
  busyCurrency: string | null;
  reload: () => Promise<void>;
  updateDraft: (currency: string, value: string) => void;
  saveOverride: (currency: string) => Promise<void>;
  clearOverride: (currency: string) => Promise<void>;
};

function buildDraftMap(rows: FxAdminRow[]): DraftMap {
  const drafts: DraftMap = {};
  for (const row of rows) {
    drafts[row.currency] = row.override ? String(row.override.rate) : '';
  }
  return drafts;
}

/**
 * Manages loading, inline validation, saving, and clearing of FX rate overrides.
 */
export function useAdminCurrency(): UseAdminCurrencyResult {
  const [rows, setRows] = useState<FxAdminRow[]>([]);
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [validationErrors, setValidationErrors] = useState<ErrorMap>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyCurrency, setBusyCurrency] = useState<string | null>(null);

  async function loadRates(showSpinner: boolean): Promise<void> {
    if (showSpinner) {
      setIsLoading(true);
    }
    setLoadError(null);
    try {
      const data = await fetchAdminFxRates();
      setRows(data.rows);
      setDrafts(buildDraftMap(data.rows));
      setValidationErrors({});
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Failed to load currency rates.'));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function init(): Promise<void> {
      try {
        const data = await fetchAdminFxRates();
        if (!active) return;
        setRows(data.rows);
        setDrafts(buildDraftMap(data.rows));
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(getErrorMessage(err, 'Failed to load currency rates.'));
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, []);

  async function reload(): Promise<void> {
    await loadRates(true);
  }

  function updateDraft(currency: string, value: string): void {
    setDrafts((prev) => ({ ...prev, [currency]: value }));
    setValidationErrors((prev) => {
      if (!prev[currency]) return prev;
      const next = { ...prev };
      delete next[currency];
      return next;
    });
  }

  async function saveOverride(currency: string): Promise<void> {
    if (busyCurrency) return;

    const validation = validateFxRateInput(drafts[currency] ?? '');
    if (!validation.valid) {
      setValidationErrors((prev) => ({ ...prev, [currency]: validation.error }));
      return;
    }

    setBusyCurrency(currency);
    try {
      await saveAdminFxOverride(currency, validation.rate);
      toast.success(`${currency} override saved.`);
      await loadRates(false);
    } catch (err) {
      toast.error(getErrorMessage(err, `Failed to save ${currency} override.`));
    } finally {
      setBusyCurrency(null);
    }
  }

  async function clearOverride(currency: string): Promise<void> {
    if (busyCurrency) return;

    setBusyCurrency(currency);
    try {
      await clearAdminFxOverride(currency);
      toast.success(`${currency} reverted to live API rate.`);
      await loadRates(false);
    } catch (err) {
      toast.error(getErrorMessage(err, `Failed to clear ${currency} override.`));
    } finally {
      setBusyCurrency(null);
    }
  }

  return {
    rows,
    drafts,
    validationErrors,
    isLoading,
    loadError,
    busyCurrency,
    reload,
    updateDraft,
    saveOverride,
    clearOverride,
  };
}
