import { useState, type FormEvent } from 'react';
import { AlertTriangle, Info, Plus, Tags } from 'lucide-react';

import Button from '@/components/ui/Button.tsx';
import Modal from '@/components/ui/Modal.tsx';
import {
  AttributeDefinitionRow,
  type AttributeDraftRow,
} from '@/components/admin/AttributeDefinitionRow.tsx';
import type {
  AdminMarketplaceCategory,
  AttributeDefinition,
  CreateMarketplaceCategoryPayload,
  UpdateMarketplaceCategoryPayload,
} from '@/types/index.ts';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ATTR_KEY_REGEX = /^[a-z][a-zA-Z0-9_]*$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEFINITIONS_PER_CATEGORY = 20;

const FORM_ID = 'admin-marketplace-category-form';

function suggestSlug(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function toDraftRows(defs: AttributeDefinition[]): AttributeDraftRow[] {
  return [...defs]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((def, idx) => ({
      localId: `${def.key}-${idx}`,
      key: def.key,
      label: def.label,
      type: def.type,
      required: def.required,
      integer: Boolean(def.integer),
      minRaw: def.min !== undefined ? String(def.min) : '',
      maxRaw: def.max !== undefined ? String(def.max) : '',
      maxLengthRaw: def.maxLength !== undefined ? String(def.maxLength) : '',
      optionsRaw: Array.isArray(def.options) ? def.options.join(', ') : '',
      placeholder: def.placeholder ?? '',
      defaultValueRaw:
        def.defaultValue !== undefined ? String(def.defaultValue) : '',
      filterable: def.filterable,
    }));
}

function createEmptyDraftRow(seq: number): AttributeDraftRow {
  return {
    localId: `new-${Date.now()}-${seq}`,
    key: '',
    label: '',
    type: 'text',
    required: false,
    integer: false,
    minRaw: '',
    maxRaw: '',
    maxLengthRaw: '',
    optionsRaw: '',
    placeholder: '',
    defaultValueRaw: '',
    filterable: false,
  };
}

function parseOptionalNumber(
  raw: string,
  fieldLabel: string,
): { value?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { error: `${fieldLabel} must be a valid finite number` };
  }
  return { value: parsed };
}

function validateAndSerializeRows(rows: AttributeDraftRow[]): {
  definitions?: AttributeDefinition[];
  error?: string;
} {
  if (rows.length > MAX_DEFINITIONS_PER_CATEGORY) {
    return {
      error: `A category can define at most ${MAX_DEFINITIONS_PER_CATEGORY} attributes`,
    };
  }

  const seenKeys = new Set<string>();
  const definitions: AttributeDefinition[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const key = row.key.trim();
    const label = row.label.trim();

    if (!key || !ATTR_KEY_REGEX.test(key) || FORBIDDEN_KEYS.has(key)) {
      return {
        error: `Specification #${i + 1}: key must start with a lowercase letter and contain only letters, digits, or underscores`,
      };
    }
    if (seenKeys.has(key)) {
      return { error: `Duplicate attribute key "${key}"` };
    }
    seenKeys.add(key);

    if (!label) {
      return { error: `Specification #${i + 1}: display label is required` };
    }

    const def: AttributeDefinition = {
      key,
      label,
      type: row.type,
      required: row.required,
      filterable: row.filterable,
      sortOrder: i + 1,
      ...(row.placeholder.trim() ? { placeholder: row.placeholder.trim() } : {}),
    };

    if (row.type === 'text') {
      const parsedLen = parseOptionalNumber(row.maxLengthRaw, `${label} max length`);
      if (parsedLen.error) return { error: parsedLen.error };
      if (parsedLen.value !== undefined) {
        if (!Number.isInteger(parsedLen.value) || parsedLen.value < 1 || parsedLen.value > 500) {
          return { error: `${label}: max length must be an integer between 1 and 500` };
        }
        def.maxLength = parsedLen.value;
      }
      const trimmedDefault = row.defaultValueRaw.trim();
      if (trimmedDefault) {
        const effectiveMax = def.maxLength ?? 100;
        if (trimmedDefault.length > effectiveMax) {
          return { error: `${label}: default value cannot exceed ${effectiveMax} characters` };
        }
        def.defaultValue = trimmedDefault;
      }
    } else if (row.type === 'number') {
      def.integer = row.integer;
      const minRes = parseOptionalNumber(row.minRaw, `${label} min`);
      if (minRes.error) return { error: minRes.error };
      const maxRes = parseOptionalNumber(row.maxRaw, `${label} max`);
      if (maxRes.error) return { error: maxRes.error };
      if (minRes.value !== undefined && maxRes.value !== undefined && minRes.value > maxRes.value) {
        return { error: `${label}: minimum value cannot exceed maximum value` };
      }
      if (minRes.value !== undefined) def.min = minRes.value;
      if (maxRes.value !== undefined) def.max = maxRes.value;

      const defaultNumRes = parseOptionalNumber(row.defaultValueRaw, `${label} default value`);
      if (defaultNumRes.error) return { error: defaultNumRes.error };
      if (defaultNumRes.value !== undefined) {
        if (def.integer && !Number.isInteger(defaultNumRes.value)) {
          return { error: `${label}: default value must be a whole number` };
        }
        if (def.min !== undefined && defaultNumRes.value < def.min) {
          return { error: `${label}: default value cannot be less than ${def.min}` };
        }
        if (def.max !== undefined && defaultNumRes.value > def.max) {
          return { error: `${label}: default value cannot exceed ${def.max}` };
        }
        def.defaultValue = defaultNumRes.value;
      }
    } else if (row.type === 'select') {
      const options = Array.from(
        new Set(
          row.optionsRaw
            .split(',')
            .map((opt) => opt.trim())
            .filter(Boolean),
        ),
      );
      if (options.length < 2 || options.length > 30) {
        return { error: `${label}: select fields require between 2 and 30 unique options` };
      }
      if (options.some((opt) => opt.length > 50)) {
        return { error: `${label}: select options cannot exceed 50 characters` };
      }
      def.options = options;
      if (row.defaultValueRaw.trim()) {
        const defaultOpt = row.defaultValueRaw.trim();
        if (!options.includes(defaultOpt)) {
          return { error: `${label}: default value "${defaultOpt}" must match one of the options` };
        }
        def.defaultValue = defaultOpt;
      }
    } else if (row.type === 'boolean') {
      if (row.defaultValueRaw === 'true') def.defaultValue = true;
      else if (row.defaultValueRaw === 'false') def.defaultValue = false;
    }

    definitions.push(def);
  }

  return { definitions };
}

type MarketplaceCategoryModalProps = {
  isOpen: boolean;
  onClose: () => void;
  category: AdminMarketplaceCategory | null;
  submitting: boolean;
  onCreate: (payload: CreateMarketplaceCategoryPayload) => Promise<void>;
  onUpdate: (id: string, patch: UpdateMarketplaceCategoryPayload) => Promise<void>;
};

/**
 * Create/Edit modal for admin-managed marketplace categories and specification
 * definitions. Enforces immutable slugs and read-only system definitions.
 */
export function MarketplaceCategoryModal({
  isOpen,
  onClose,
  category,
  submitting,
  onCreate,
  onUpdate,
}: MarketplaceCategoryModalProps) {
  if (!isOpen) return null;

  return (
    <MarketplaceCategoryModalContent
      key={category?.id ?? 'create'}
      onClose={onClose}
      category={category}
      submitting={submitting}
      onCreate={onCreate}
      onUpdate={onUpdate}
    />
  );
}

function MarketplaceCategoryModalContent({
  onClose,
  category,
  submitting,
  onCreate,
  onUpdate,
}: Omit<MarketplaceCategoryModalProps, 'isOpen'>) {
  const isEditing = Boolean(category);
  const isSystemLocked = Boolean(category?.isSystem);

  const [label, setLabel] = useState(category?.label ?? '');
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(category));
  const [description, setDescription] = useState(category?.description ?? '');
  const [defaultProductType, setDefaultProductType] = useState<'' | 'physical' | 'service'>(
    category?.defaultProductType ?? '',
  );
  const [sortOrderRaw, setSortOrderRaw] = useState(
    category ? String(category.sortOrder) : '10',
  );
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [rows, setRows] = useState<AttributeDraftRow[]>(() =>
    category ? toDraftRows(category.attributeDefinitions) : [],
  );
  const [rowCounter, setRowCounter] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);

  const handleLabelChange = (nextLabel: string) => {
    setLabel(nextLabel);
    if (!isEditing && !slugEdited) {
      setSlug(suggestSlug(nextLabel));
    }
  };

  const handleAddRow = () => {
    if (rows.length >= MAX_DEFINITIONS_PER_CATEGORY) {
      setFormError(`Maximum of ${MAX_DEFINITIONS_PER_CATEGORY} attribute definitions reached`);
      return;
    }
    setFormError(null);
    setRows((prev) => [...prev, createEmptyDraftRow(rowCounter)]);
    setRowCounter((c) => c + 1);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedLabel = label.trim();
    const trimmedSlug = slug.trim();
    if (!trimmedLabel || trimmedLabel.length < 2 || trimmedLabel.length > 80) {
      setFormError('Category label must be between 2 and 80 characters');
      return;
    }
    if (!isEditing && (!trimmedSlug || trimmedSlug.length > 40 || !SLUG_REGEX.test(trimmedSlug))) {
      setFormError('Slug must use lowercase letters, numbers, and single hyphens (max 40 chars)');
      return;
    }

    const sortOrder = Number(sortOrderRaw.trim());
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setFormError('Sort order must be a whole number (0 or greater)');
      return;
    }

    let serializedDefs: AttributeDefinition[] = [];
    if (!isSystemLocked) {
      const defRes = validateAndSerializeRows(rows);
      if (defRes.error || !defRes.definitions) {
        setFormError(defRes.error || 'Invalid attribute definition');
        return;
      }
      serializedDefs = defRes.definitions;
    }

    const normalizedDesc = description.trim() || null;
    const normalizedType = defaultProductType || null;

    try {
      if (category) {
        const patch: UpdateMarketplaceCategoryPayload = {
          label: trimmedLabel,
          description: normalizedDesc,
          sortOrder,
          ...(!isSystemLocked
            ? {
                defaultProductType: normalizedType,
                attributeDefinitions: serializedDefs,
                isActive,
              }
            : {}),
        };
        await onUpdate(category.id, patch);
      } else {
        await onCreate({
          slug: trimmedSlug,
          label: trimmedLabel,
          description: normalizedDesc,
          defaultProductType: normalizedType,
          attributeDefinitions: serializedDefs,
          sortOrder,
          isActive,
        });
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error && err.message ? err.message : 'Failed to save category',
      );
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      dismissible={false}
      size='lg'
      title={isEditing ? `Edit Category: ${category?.label}` : 'Add Marketplace Category'}
      subtitle={
        isEditing
          ? `Slug: ${category?.slug}`
          : 'Define category metadata and specification filters for merchants.'
      }
      icon={<Tags className='h-5 w-5 text-purple-600' />}
      footer={
        <div className='flex w-full items-center justify-end gap-2'>
          <Button type='button' variant='ghost' onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type='submit'
            form={FORM_ID}
            variant='primary'
            isLoading={submitting}
            disabled={submitting}
          >
            {isEditing ? 'Save Category' : 'Create Category'}
          </Button>
        </div>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className='space-y-4'>
        {isSystemLocked && (
          <div className='flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900'>
            <Info className='h-4 w-4 text-blue-600 mt-0.5 shrink-0' />
            <span>
              Built-in system categories cannot be disabled, and their specification
              definitions and default product type are locked to preserve schema parity.
              You can update the display label, description, and sort order.
            </span>
          </div>
        )}

        {isEditing && !isSystemLocked && (category?.productCount ?? 0) > 0 && (
          <div className='flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900'>
            <AlertTriangle className='h-4 w-4 text-amber-600 mt-0.5 shrink-0' />
            <span>
              {category?.productCount} existing listing
              {category?.productCount === 1 ? '' : 's'} currently use this category.
              Changes to specifications take effect when merchants next edit or re-submit.
            </span>
          </div>
        )}

        {formError && (
          <div
            role='alert'
            className='rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700'
          >
            {formError}
          </div>
        )}

        <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
          <div>
            <label htmlFor='category-label-input' className='block text-xs font-medium text-gray-700 mb-1'>
              Category Label <span className='text-red-500'>*</span>
            </label>
            <input
              id='category-label-input'
              type='text'
              value={label}
              onChange={(e) => handleLabelChange(e.target.value)}
              placeholder='e.g. Phones & Tablets'
              className='w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500'
              required
            />
          </div>

          <div>
            <label htmlFor='category-slug-input' className='block text-xs font-medium text-gray-700 mb-1'>
              URL Slug <span className='text-red-500'>*</span>
            </label>
            <input
              id='category-slug-input'
              type='text'
              value={slug}
              disabled={isEditing}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value);
              }}
              placeholder='e.g. phones-tablets'
              className='w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100 disabled:text-gray-500'
              required
            />
            {isEditing && (
              <p className='mt-1 text-[11px] text-gray-400'>
                Slugs are immutable once created.
              </p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor='category-desc-input' className='block text-xs font-medium text-gray-700 mb-1'>
            Description
          </label>
          <textarea
            id='category-desc-input'
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder='Brief summary of items listed under this category...'
            className='w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500'
            maxLength={500}
          />
        </div>

        <div className='grid grid-cols-1 sm:grid-cols-3 gap-3 items-end'>
          <div>
            <label htmlFor='category-type-select' className='block text-xs font-medium text-gray-700 mb-1'>
              Default Product Type
            </label>
            <select
              id='category-type-select'
              value={defaultProductType}
              disabled={isSystemLocked}
              onChange={(e) =>
                setDefaultProductType(e.target.value as '' | 'physical' | 'service')
              }
              className='w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            >
              <option value=''>Merchant decides</option>
              <option value='physical'>Physical</option>
              <option value='service'>Service</option>
            </select>
          </div>

          <div>
            <label htmlFor='category-sort-input' className='block text-xs font-medium text-gray-700 mb-1'>
              Sort Order
            </label>
            <input
              id='category-sort-input'
              type='number'
              min={0}
              step={1}
              value={sortOrderRaw}
              onChange={(e) => setSortOrderRaw(e.target.value)}
              className='w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500'
            />
          </div>

          <label
            htmlFor='category-active-checkbox'
            className='flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 cursor-pointer'
          >
            <input
              id='category-active-checkbox'
              type='checkbox'
              checked={isActive}
              disabled={isSystemLocked}
              onChange={(e) => setIsActive(e.target.checked)}
              className='h-4 w-4 rounded text-purple-600'
            />
            <span>Active category</span>
          </label>
        </div>

        <div className='border-t border-gray-200 pt-3 space-y-2.5'>
          <div className='flex items-center justify-between'>
            <div>
              <h3 className='text-xs font-semibold uppercase tracking-wide text-gray-700'>
                Specification Definitions ({rows.length})
              </h3>
              <p className='text-[11px] text-gray-500'>
                Fields shown to merchants when listing items in this category.
              </p>
            </div>
            {!isSystemLocked && (
              <Button type='button' size='sm' variant='secondary' onClick={handleAddRow}>
                <Plus className='h-3.5 w-3.5' />
                <span>Add Specification</span>
              </Button>
            )}
          </div>

          {rows.length === 0 ? (
            <p className='rounded-lg border border-dashed border-gray-300 p-4 text-center text-xs text-gray-500'>
              No required or structured fields defined. Merchants can add free-form
              key/value specifications.
            </p>
          ) : (
            <div className='space-y-2.5'>
              {rows.map((row, idx) => (
                <AttributeDefinitionRow
                  key={row.localId}
                  index={idx}
                  row={row}
                  disabled={isSystemLocked}
                  onChange={(updatedRow) =>
                    setRows((prev) =>
                      prev.map((item, i) => (i === idx ? updatedRow : item)),
                    )
                  }
                  onRemove={() =>
                    setRows((prev) => prev.filter((_, i) => i !== idx))
                  }
                />
              ))}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
