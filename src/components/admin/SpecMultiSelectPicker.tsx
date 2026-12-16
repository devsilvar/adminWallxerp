import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Search, X } from 'lucide-react';

import Button from '@/components/ui/Button.tsx';
import type { MarketplaceAttributeItem } from '@/types/index.ts';

export type DraftCategoryAttachment = {
  attributeId: string;
  key: string;
  specLabel: string;
  specType: MarketplaceAttributeItem['type'];
  specPlaceholder: string | null;
  specOptions: string[] | null;
  required: boolean;
  filterable: boolean;
  labelOverride: string;
  placeholderOverride: string;
};

type SpecMultiSelectPickerProps = {
  attributes: MarketplaceAttributeItem[];
  selected: DraftCategoryAttachment[];
  maxSelections?: number;
  disabled?: boolean;
  onToggleSpec: (spec: MarketplaceAttributeItem) => void;
  onChangeAttachment: (
    attributeId: string,
    patch: Partial<Pick<DraftCategoryAttachment, 'required' | 'filterable' | 'labelOverride' | 'placeholderOverride'>>,
  ) => void;
  onMoveAttachment: (index: number, direction: -1 | 1) => void;
  onOpenCreateNewSpec?: () => void;
};

/**
 * Searchable multi-select specification checklist + per-category override rows.
 */
export function SpecMultiSelectPicker({
  attributes,
  selected,
  maxSelections = 20,
  disabled = false,
  onToggleSpec,
  onChangeAttachment,
  onMoveAttachment,
  onOpenCreateNewSpec,
}: SpecMultiSelectPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const selectedIds = new Set(selected.map((s) => s.attributeId));
  const activeLibrary = [...attributes]
    .filter((attr) => attr.isActive)
    .sort((a, b) => a.label.localeCompare(b.label));

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleChecklist = normalizedQuery
    ? activeLibrary.filter(
        (attr) =>
          attr.label.toLowerCase().includes(normalizedQuery) ||
          attr.key.toLowerCase().includes(normalizedQuery),
      )
    : activeLibrary;

  const toggleExpand = (attributeId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(attributeId)) next.delete(attributeId);
      else next.add(attributeId);
      return next;
    });
  };

  return (
    <div className='border-t border-gray-200 pt-3 space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h3 className='text-xs font-semibold uppercase tracking-wide text-gray-700'>
            Specifications ({selected.length} / {maxSelections})
          </h3>
          <p className='text-[11px] text-gray-500'>
            Select reusable specifications from the library or create a new one inline.
          </p>
        </div>

        {onOpenCreateNewSpec && (
          <Button
            type='button'
            size='sm'
            variant='secondary'
            disabled={disabled || selected.length >= maxSelections}
            onClick={onOpenCreateNewSpec}
          >
            <Plus className='h-3.5 w-3.5' />
            <span>New Specific</span>
          </Button>
        )}
      </div>

      <div className='rounded-lg border border-gray-200 bg-white'>
        <div className='border-b border-gray-100 p-2'>
          <div className='relative'>
            <Search className='h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2 pointer-events-none' />
            <input
              type='text'
              aria-label='Search specifications'
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search specifications (e.g. Color, Brand, Size)...'
              className='w-full rounded-md border border-gray-200 bg-gray-50 pl-8 pr-2.5 py-1 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500'
            />
          </div>
        </div>

        <div className='max-h-44 overflow-y-auto divide-y divide-gray-100'>
          {visibleChecklist.length === 0 ? (
            <p className='p-3 text-center text-xs text-gray-500'>
              {normalizedQuery
                ? 'No specifications match your search.'
                : 'No specifications available yet. Click "+ New Specific" to add one.'}
            </p>
          ) : (
            visibleChecklist.map((spec) => {
              const checked = selectedIds.has(spec.id);
              const atLimit = !checked && selected.length >= maxSelections;
              return (
                <label
                  key={spec.id}
                  htmlFor={`picker-spec-${spec.id}`}
                  className='flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-gray-50 cursor-pointer'
                >
                  <span className='flex items-center gap-2 min-w-0'>
                    <input
                      id={`picker-spec-${spec.id}`}
                      type='checkbox'
                      checked={checked}
                      disabled={disabled || atLimit}
                      onChange={() => onToggleSpec(spec)}
                      className='h-3.5 w-3.5 rounded text-purple-600'
                    />
                    <span className='font-medium text-gray-900 truncate'>
                      {spec.label}
                    </span>
                    <span className='font-mono text-[11px] text-gray-500'>
                      {spec.key}
                    </span>
                  </span>
                  <span className='shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] capitalize text-gray-600'>
                    {spec.type}
                    {spec.type === 'select' && spec.options
                      ? ` (${spec.options.length})`
                      : ''}
                  </span>
                </label>
              );
            })
          )}
        </div>
      </div>

      {selected.length === 0 ? (
        <p className='rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500'>
          No specifications attached yet. Sellers can still enter free-form details.
        </p>
      ) : (
        <div className='space-y-2'>
          {selected.map((item, idx) => {
            const isExpanded = expandedIds.has(item.attributeId);
            const hasOverride =
              item.labelOverride.trim().length > 0 ||
              item.placeholderOverride.trim().length > 0;

            return (
              <div
                key={item.attributeId}
                className='rounded-lg border border-gray-200 bg-gray-50 p-2.5 space-y-2'
              >
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex items-center gap-2 min-w-0'>
                    <span className='text-[11px] font-semibold text-gray-500'>
                      #{idx + 1}
                    </span>
                    <span className='text-xs font-semibold text-gray-900 truncate'>
                      {item.labelOverride.trim() || item.specLabel}
                    </span>
                    <span className='rounded bg-white border border-gray-200 px-1.5 py-0.5 font-mono text-[10px] text-gray-600'>
                      {item.key} · {item.specType}
                    </span>
                    {hasOverride && (
                      <span className='rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700'>
                        Customized
                      </span>
                    )}
                  </div>

                  <div className='flex items-center gap-3'>
                    <label
                      htmlFor={`att-req-${item.attributeId}`}
                      className='inline-flex items-center gap-1 text-xs text-gray-700 cursor-pointer'
                    >
                      <input
                        id={`att-req-${item.attributeId}`}
                        type='checkbox'
                        aria-label={`Required ${item.specLabel}`}
                        checked={item.required}
                        disabled={disabled}
                        onChange={(e) =>
                          onChangeAttachment(item.attributeId, {
                            required: e.target.checked,
                          })
                        }
                        className='h-3.5 w-3.5 rounded text-purple-600'
                      />
                      <span>Required</span>
                    </label>

                    <label
                      htmlFor={`att-filt-${item.attributeId}`}
                      className='inline-flex items-center gap-1 text-xs text-gray-700 cursor-pointer'
                    >
                      <input
                        id={`att-filt-${item.attributeId}`}
                        type='checkbox'
                        aria-label={`Filterable ${item.specLabel}`}
                        checked={item.filterable}
                        disabled={disabled}
                        onChange={(e) =>
                          onChangeAttachment(item.attributeId, {
                            filterable: e.target.checked,
                          })
                        }
                        className='h-3.5 w-3.5 rounded text-purple-600'
                      />
                      <span>Filterable</span>
                    </label>

                    <div className='flex items-center gap-1'>
                      <button
                        type='button'
                        aria-label={`Move ${item.specLabel} up`}
                        disabled={disabled || idx === 0}
                        onClick={() => onMoveAttachment(idx, -1)}
                        className='rounded p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-40'
                      >
                        <ArrowUp className='h-3.5 w-3.5' />
                      </button>
                      <button
                        type='button'
                        aria-label={`Move ${item.specLabel} down`}
                        disabled={disabled || idx === selected.length - 1}
                        onClick={() => onMoveAttachment(idx, 1)}
                        className='rounded p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-40'
                      >
                        <ArrowDown className='h-3.5 w-3.5' />
                      </button>
                      <button
                        type='button'
                        aria-label={`Customize ${item.specLabel} for this category`}
                        aria-expanded={isExpanded}
                        disabled={disabled}
                        onClick={() => toggleExpand(item.attributeId)}
                        className='inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] text-purple-700 hover:bg-purple-50'
                      >
                        {isExpanded ? (
                          <ChevronDown className='h-3 w-3' />
                        ) : (
                          <ChevronRight className='h-3 w-3' />
                        )}
                        <span>Customize</span>
                      </button>
                      <button
                        type='button'
                        aria-label={`Detach ${item.specLabel}`}
                        disabled={disabled}
                        onClick={() => {
                          const specMatch = attributes.find((a) => a.id === item.attributeId);
                          if (specMatch) {
                            onToggleSpec(specMatch);
                          } else {
                            onToggleSpec({
                              id: item.attributeId,
                              key: item.key,
                              label: item.specLabel,
                              type: item.specType,
                              required: item.required,
                              integer: null,
                              min: null,
                              max: null,
                              maxLength: null,
                              options: item.specOptions,
                              placeholder: item.specPlaceholder,
                              defaultValue: null,
                              filterable: item.filterable,
                              isActive: false,
                              attachedCategories: [],
                              createdAt: '',
                              updatedAt: '',
                            });
                          }
                        }}
                        className='rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-40'
                      >
                        <X className='h-3.5 w-3.5' />
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-gray-200'>
                    <div>
                      <label
                        htmlFor={`override-label-${item.attributeId}`}
                        className='block text-[11px] font-medium text-gray-600 mb-1'
                      >
                        Category Label Override (default: {item.specLabel})
                      </label>
                      <input
                        id={`override-label-${item.attributeId}`}
                        type='text'
                        maxLength={80}
                        disabled={disabled}
                        value={item.labelOverride}
                        onChange={(e) =>
                          onChangeAttachment(item.attributeId, {
                            labelOverride: e.target.value,
                          })
                        }
                        placeholder={item.specLabel}
                        className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500'
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`override-placeholder-${item.attributeId}`}
                        className='block text-[11px] font-medium text-gray-600 mb-1'
                      >
                        Category Placeholder Override
                      </label>
                      <input
                        id={`override-placeholder-${item.attributeId}`}
                        type='text'
                        maxLength={120}
                        disabled={disabled}
                        value={item.placeholderOverride}
                        onChange={(e) =>
                          onChangeAttachment(item.attributeId, {
                            placeholderOverride: e.target.value,
                          })
                        }
                        placeholder={item.specPlaceholder ?? 'Inherit shared placeholder'}
                        className='w-full rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500'
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
