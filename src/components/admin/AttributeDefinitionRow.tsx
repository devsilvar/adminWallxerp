import { Trash2 } from 'lucide-react';

import type { AttributeDraftRow } from '@/services/marketplaceCategories.ts';
import type { AttributeFieldType } from '@/types/index.ts';

type AttributeDefinitionRowProps = {
  index?: number;
  row: AttributeDraftRow;
  disabled: boolean;
  lockKeyAndType?: boolean;
  hideHeaderRemove?: boolean;
  onChange: (next: AttributeDraftRow) => void;
  onRemove?: () => void;
};

/**
 * Shared specification field editor reused by MarketplaceAttributeModal and inline category creation.
 */
export function AttributeDefinitionRow({
  index = 0,
  row,
  disabled,
  lockKeyAndType = false,
  hideHeaderRemove = false,
  onChange,
  onRemove,
}: AttributeDefinitionRowProps) {
  const prefix = `attr-def-${row.localId}`;
  const update = (patch: Partial<AttributeDraftRow>) =>
    onChange({ ...row, ...patch });

  const keyDisabled = disabled || lockKeyAndType;
  const typeDisabled = disabled || lockKeyAndType;

  return (
    <div className='rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2.5'>
      {!hideHeaderRemove && (
        <div className='flex items-center justify-between gap-2'>
          <span className='text-xs font-semibold text-gray-700'>
            Specification #{index + 1}
          </span>
          {!disabled && onRemove && (
            <button
              type='button'
              onClick={onRemove}
              aria-label={`Remove specification ${row.label || row.key || index + 1}`}
              className='inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50 transition-colors'
            >
              <Trash2 className='h-3.5 w-3.5' />
              <span>Remove</span>
            </button>
          )}
        </div>
      )}

      <div className='grid grid-cols-1 sm:grid-cols-3 gap-2.5'>
        <div>
          <label
            htmlFor={`${prefix}-label`}
            className='block text-[11px] font-medium text-gray-600 mb-1'
          >
            Display Label <span className='text-red-500'>*</span>
          </label>
          <input
            id={`${prefix}-label`}
            type='text'
            value={row.label}
            disabled={disabled}
            onChange={(e) => update({ label: e.target.value })}
            placeholder='e.g. Brand'
            className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-key`}
            className='block text-[11px] font-medium text-gray-600 mb-1'
          >
            Field Key <span className='text-red-500'>*</span>
          </label>
          <input
            id={`${prefix}-key`}
            type='text'
            value={row.key}
            disabled={keyDisabled}
            onChange={(e) => update({ key: e.target.value })}
            placeholder='e.g. brand'
            className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100 disabled:text-gray-500'
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-type`}
            className='block text-[11px] font-medium text-gray-600 mb-1'
          >
            Field Type
          </label>
          <select
            id={`${prefix}-type`}
            value={row.type}
            disabled={typeDisabled}
            onChange={(e) =>
              update({
                type: e.target.value as AttributeFieldType,
                defaultValueRaw: '',
              })
            }
            className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100 disabled:text-gray-500'
          >
            <option value='text'>Text</option>
            <option value='number'>Number</option>
            <option value='boolean'>Yes / No (Boolean)</option>
            <option value='select'>Select Options</option>
          </select>
        </div>
      </div>

      {lockKeyAndType && (
        <p className='text-[11px] text-gray-500'>
          Field key and type are locked once created so existing seller listings stay valid.
        </p>
      )}

      {row.type === 'text' && (
        <div className='grid grid-cols-1 sm:grid-cols-3 gap-2.5'>
          <div>
            <label
              htmlFor={`${prefix}-maxLength`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Max Length
            </label>
            <input
              id={`${prefix}-maxLength`}
              type='number'
              min={1}
              max={1000}
              value={row.maxLengthRaw}
              disabled={disabled}
              onChange={(e) => update({ maxLengthRaw: e.target.value })}
              placeholder='100'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
          <div>
            <label
              htmlFor={`${prefix}-placeholder`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Placeholder Hint
            </label>
            <input
              id={`${prefix}-placeholder`}
              type='text'
              value={row.placeholder}
              disabled={disabled}
              onChange={(e) => update({ placeholder: e.target.value })}
              placeholder='e.g. Samsung, Apple'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
          <div>
            <label
              htmlFor={`${prefix}-text-default`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Default Value (optional)
            </label>
            <input
              id={`${prefix}-text-default`}
              type='text'
              maxLength={120}
              value={row.defaultValueRaw}
              disabled={disabled}
              onChange={(e) => update({ defaultValueRaw: e.target.value })}
              placeholder='Optional default'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
        </div>
      )}

      {row.type === 'number' && (
        <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5'>
          <div>
            <label
              htmlFor={`${prefix}-min`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Minimum Value
            </label>
            <input
              id={`${prefix}-min`}
              type='number'
              value={row.minRaw}
              disabled={disabled}
              onChange={(e) => update({ minRaw: e.target.value })}
              placeholder='0'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
          <div>
            <label
              htmlFor={`${prefix}-max`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Maximum Value
            </label>
            <input
              id={`${prefix}-max`}
              type='number'
              value={row.maxRaw}
              disabled={disabled}
              onChange={(e) => update({ maxRaw: e.target.value })}
              placeholder='Optional'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
          <div>
            <label
              htmlFor={`${prefix}-placeholder`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Placeholder Hint
            </label>
            <input
              id={`${prefix}-placeholder`}
              type='text'
              value={row.placeholder}
              disabled={disabled}
              onChange={(e) => update({ placeholder: e.target.value })}
              placeholder='e.g. 12'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
          <div>
            <label
              htmlFor={`${prefix}-number-default`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Default Value (optional)
            </label>
            <input
              id={`${prefix}-number-default`}
              type='number'
              step={row.integer ? '1' : 'any'}
              value={row.defaultValueRaw}
              disabled={disabled}
              onChange={(e) => update({ defaultValueRaw: e.target.value })}
              placeholder='Optional'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
        </div>
      )}

      {row.type === 'select' && (
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5'>
          <div>
            <label
              htmlFor={`${prefix}-options`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Options (comma-separated) <span className='text-red-500'>*</span>
            </label>
            <input
              id={`${prefix}-options`}
              type='text'
              value={row.optionsRaw}
              disabled={disabled}
              onChange={(e) => update({ optionsRaw: e.target.value })}
              placeholder='e.g. 64GB, 128GB, 256GB'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
          <div>
            <label
              htmlFor={`${prefix}-default`}
              className='block text-[11px] font-medium text-gray-600 mb-1'
            >
              Default Value (optional)
            </label>
            <input
              id={`${prefix}-default`}
              type='text'
              value={row.defaultValueRaw}
              disabled={disabled}
              onChange={(e) => update({ defaultValueRaw: e.target.value })}
              placeholder='Must match one option'
              className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            />
          </div>
        </div>
      )}

      {row.type === 'boolean' && (
        <div>
          <label
            htmlFor={`${prefix}-bool-default`}
            className='block text-[11px] font-medium text-gray-600 mb-1'
          >
            Default Boolean State
          </label>
          <select
            id={`${prefix}-bool-default`}
            value={row.defaultValueRaw}
            disabled={disabled}
            onChange={(e) => update({ defaultValueRaw: e.target.value })}
            className='w-full sm:w-48 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
          >
            <option value=''>No explicit default (false)</option>
            <option value='false'>No (false)</option>
            <option value='true'>Yes (true)</option>
          </select>
        </div>
      )}

      <div className='flex flex-wrap items-center gap-4 pt-1'>
        <label
          htmlFor={`${prefix}-required`}
          className='inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer'
        >
          <input
            id={`${prefix}-required`}
            type='checkbox'
            checked={row.required}
            disabled={disabled}
            onChange={(e) => update({ required: e.target.checked })}
            className='h-3.5 w-3.5 rounded text-purple-600'
          />
          <span>Required by default</span>
        </label>

        <label
          htmlFor={`${prefix}-filterable`}
          className='inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer'
        >
          <input
            id={`${prefix}-filterable`}
            type='checkbox'
            checked={row.filterable}
            disabled={disabled}
            onChange={(e) => update({ filterable: e.target.checked })}
            className='h-3.5 w-3.5 rounded text-purple-600'
          />
          <span>Filterable by default</span>
        </label>

        {row.type === 'number' && (
          <label
            htmlFor={`${prefix}-integer`}
            className='inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer'
          >
            <input
              id={`${prefix}-integer`}
              type='checkbox'
              checked={row.integer}
              disabled={disabled}
              onChange={(e) => update({ integer: e.target.checked })}
              className='h-3.5 w-3.5 rounded text-purple-600'
            />
            <span>Whole numbers only</span>
          </label>
        )}
      </div>
    </div>
  );
}
