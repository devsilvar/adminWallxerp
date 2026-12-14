import Button from '@/components/ui/Button.tsx';
import StatusPill from '@/pages/admin/shared/StatusPill.tsx';
import { formatStamp } from '@/pages/admin/shared/format.ts';
import type { FxAdminRow } from '@/services/fx-admin.service.ts';
import {
  formatRawFxRate,
  getCurrencyLabel,
  getFxRowStatus,
} from '@/utils/fx-currency.ts';

type FxCurrencyRowProps = {
  row: FxAdminRow;
  draftValue: string;
  validationError?: string;
  isBusy: boolean;
  onDraftChange: (currency: string, value: string) => void;
  onSave: (currency: string) => void;
  onClear: (currency: string) => void;
};

/**
 * Renders one currency row in the admin FX override table (desktop row, stacked mobile card).
 */
export function FxCurrencyRow({
  row,
  draftValue,
  validationError,
  isBusy,
  onDraftChange,
  onSave,
  onClear,
}: FxCurrencyRowProps) {
  const status = getFxRowStatus(row);
  const inputId = `fx-override-rate-${row.currency}`;
  const isClearable = Boolean(row.override?.enabled);
  const apiRateText = row.editable
    ? formatRawFxRate(row.apiRate)
    : formatRawFxRate(row.apiRate, 6);

  return (
    <tr className='flex flex-col gap-2.5 px-4 py-3 md:table-row'>
      <td className='block md:table-cell md:px-4 md:py-3 md:align-middle'>
        <div className='font-mono text-xs font-semibold text-ink'>{row.currency}</div>
        <div className='text-[11px] text-ink-muted'>{getCurrencyLabel(row.currency)}</div>
      </td>

      <td className='block md:table-cell md:px-4 md:py-3 md:align-middle'>
        <span className='mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden'>
          Live API Rate
        </span>
        <span className='font-mono text-xs tabular-nums text-ink'>{apiRateText}</span>
      </td>

      <td className='block md:table-cell md:px-4 md:py-3 md:align-middle'>
        <span className='mb-1 block text-[10px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden'>
          Override (NGN per 1 {row.currency})
        </span>
        {row.editable ? (
          <div>
            <label htmlFor={inputId} className='sr-only'>
              Override rate for {row.currency}
            </label>
            <input
              id={inputId}
              type='text'
              inputMode='decimal'
              value={draftValue}
              disabled={isBusy}
              placeholder='Live API rate'
              aria-invalid={Boolean(validationError)}
              onChange={(e) => onDraftChange(row.currency, e.target.value)}
              className='h-8 w-full rounded border border-hairline-strong bg-panel px-2.5 font-mono text-xs text-ink focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 focus:outline-none md:w-36'
            />
            {validationError && (
              <p className='mt-1 text-[11px] text-danger-600' role='alert'>
                {validationError}
              </p>
            )}
          </div>
        ) : (
          <span className='font-mono text-xs tabular-nums text-ink-muted'>1.000000</span>
        )}
      </td>

      <td className='block md:table-cell md:px-4 md:py-3 md:align-middle'>
        <div className='flex flex-col items-start gap-1'>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          {row.override && (
            <span className='text-[10px] text-ink-subtle'>
              {formatStamp(row.override.updatedAt)}
              {row.override.updatedBy ? ` · ${row.override.updatedBy}` : ''}
            </span>
          )}
        </div>
      </td>

      <td className='block md:table-cell md:px-4 md:py-3 md:text-right md:align-middle'>
        {row.editable ? (
          <div className='flex items-center gap-2 md:justify-end'>
            <Button
              type='button'
              size='sm'
              isLoading={isBusy}
              disabled={isBusy}
              onClick={() => onSave(row.currency)}
            >
              Save
            </Button>
            <Button
              type='button'
              size='sm'
              variant='secondary'
              disabled={isBusy || !isClearable}
              onClick={() => onClear(row.currency)}
            >
              Clear
            </Button>
          </div>
        ) : (
          <span className='text-[11px] text-ink-subtle'>Fixed pivot</span>
        )}
      </td>
    </tr>
  );
}
