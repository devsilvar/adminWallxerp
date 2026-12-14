import api from '@/lib/axios.ts';

export type FxOverrideInfo = {
  rate: number;
  enabled: boolean;
  updatedAt: string;
  updatedBy: string | null;
};

export type FxAdminRow = {
  currency: string;
  apiRate: number | null;
  override: FxOverrideInfo | null;
  editable: boolean;
};

export type FxAdminRatesResponse = {
  base: 'NGN';
  rows: FxAdminRow[];
};

export type FxOverrideSaveResult = {
  currency: string;
  rate: number | null;
  enabled: boolean;
  updatedAt: string | null;
};

/**
 * Fetches all configured display currencies with live provider rates and current overrides.
 */
export async function fetchAdminFxRates(): Promise<FxAdminRatesResponse> {
  const response = await api.get<{ success: boolean; data: FxAdminRatesResponse }>(
    '/admin/settings/fx'
  );
  return response.data.data;
}

/**
 * Saves and enables an override rate for a display currency.
 */
export async function saveAdminFxOverride(
  currency: string,
  rate: number
): Promise<FxOverrideSaveResult> {
  const response = await api.put<{ success: boolean; data: FxOverrideSaveResult }>(
    `/admin/settings/fx/${encodeURIComponent(currency)}`,
    { rate, enabled: true }
  );
  return response.data.data;
}

/**
 * Disables an override for a display currency so live API pricing resumes.
 */
export async function clearAdminFxOverride(currency: string): Promise<FxOverrideSaveResult> {
  const response = await api.put<{ success: boolean; data: FxOverrideSaveResult }>(
    `/admin/settings/fx/${encodeURIComponent(currency)}`,
    { enabled: false }
  );
  return response.data.data;
}
