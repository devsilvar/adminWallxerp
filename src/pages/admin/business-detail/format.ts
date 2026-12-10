import { formatStamp } from '../shared/format';

/**
 * Formats nullable strings with an explicit em-dash fallback.
 * @param value - Optional display string
 */
export function displayText(value?: string | null): string {
  return value && value.trim().length > 0 ? value : '—';
}

/**
 * Formats nullable ISO timestamps using the console timestamp formatter or em-dash.
 * @param value - Optional ISO timestamp
 */
export function displayStamp(value?: string | null): string {
  return value ? formatStamp(value) : '—';
}
