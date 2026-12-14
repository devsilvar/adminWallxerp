import { AlertTriangle } from 'lucide-react';

import ErrorState from '@/components/ui/ErrorState.tsx';
import { TableSkeleton } from '@/components/ui/Skeleton.tsx';
import { FxCurrencyRow } from '@/components/admin/FxCurrencyRow.tsx';
import { useAdminCurrency } from '@/hooks/useAdminCurrency.ts';
import PageHeader from '@/pages/admin/shared/PageHeader.tsx';
import { Panel, PanelHeader } from '@/pages/admin/shared/Panel.tsx';
import {
  FX_CACHE_NOTICE,
  FX_UNAVAILABLE_WARNING,
} from '@/utils/fx-currency.ts';

/**
 * Admin currency override console (`/admin/currency`).
 * Displays live NGN-per-unit API rates and lets admins set or disable overrides.
 */
export function AdminCurrency() {
  const {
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
  } = useAdminCurrency();

  const hasUnavailableRate = rows.some((row) => row.editable && row.apiRate === null);

  return (
    <div className='space-y-4 pb-10'>
      <PageHeader title='Currency Rates' hint={FX_CACHE_NOTICE} />

      {hasUnavailableRate && (
        <div
          role='status'
          className='flex items-center gap-2 rounded-panel border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-700'
        >
          <AlertTriangle className='h-4 w-4 shrink-0' aria-hidden='true' />
          <span>{FX_UNAVAILABLE_WARNING}</span>
        </div>
      )}

      {isLoading && <TableSkeleton rows={6} columns={5} />}

      {!isLoading && loadError && (
        <ErrorState message={loadError} onRetry={() => void reload()} />
      )}

      {!isLoading && !loadError && (
        <Panel>
          <PanelHeader
            title='Display Currency Overrides (NGN Base)'
            hint='Rates are NGN per 1 unit of foreign currency, up to 6 decimal places.'
          />
          <div className='overflow-x-hidden'>
            <table className='w-full border-collapse text-left text-xs'>
              <thead className='hidden border-b border-hairline bg-panel-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-muted md:table-header-group'>
                <tr>
                  <th className='px-4 py-2.5'>Currency</th>
                  <th className='px-4 py-2.5'>Live API Rate</th>
                  <th className='px-4 py-2.5'>Override</th>
                  <th className='px-4 py-2.5'>Status</th>
                  <th className='px-4 py-2.5 text-right'>Actions</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-hairline'>
                {rows.map((row) => (
                  <FxCurrencyRow
                    key={row.currency}
                    row={row}
                    draftValue={drafts[row.currency] ?? ''}
                    validationError={validationErrors[row.currency]}
                    isBusy={busyCurrency === row.currency}
                    onDraftChange={updateDraft}
                    onSave={(code) => void saveOverride(code)}
                    onClear={(code) => void clearOverride(code)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
