import { useState, type FormEvent } from 'react';
import { AlertTriangle, Info, Tags } from 'lucide-react';

import Button from '@/components/ui/Button.tsx';
import Modal from '@/components/ui/Modal.tsx';
import { AttributeDefinitionRow } from '@/components/admin/AttributeDefinitionRow.tsx';
import {
  createEmptyAttributeDraft,
  suggestAttributeKey,
  validateAttributeDraft,
  type AttributeDraftRow,
} from '@/services/marketplaceCategories.ts';
import {
  SpecMultiSelectPicker,
  type DraftCategoryAttachment,
} from '@/components/admin/SpecMultiSelectPicker.tsx';
import type {
  AdminMarketplaceCategory,
  AttributeDefinition,
  CategoryAttributeAttachmentInput,
  CategoryAttributeAttachmentView,
  CreateMarketplaceAttributePayload,
  CreateMarketplaceCategoryPayload,
  MarketplaceAttributeItem,
  UpdateMarketplaceCategoryPayload,
} from '@/types/index.ts';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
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

function attachmentViewToDraft(
  att: CategoryAttributeAttachmentView,
): DraftCategoryAttachment {
  return {
    attributeId: att.attributeId,
    key: att.key,
    specLabel: att.specLabel,
    specType: att.specType,
    specPlaceholder: att.specPlaceholder,
    specOptions: att.specOptions ?? null,
    required: att.required,
    filterable: att.filterableOverride ?? att.specFilterable,
    labelOverride: att.labelOverride ?? '',
    placeholderOverride: att.placeholderOverride ?? '',
  };
}

function deriveInitialAttachments(
  category: AdminMarketplaceCategory | null,
  library: MarketplaceAttributeItem[],
): DraftCategoryAttachment[] {
  if (!category) return [];
  if (Array.isArray(category.attachments)) {
    return [...category.attachments]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(attachmentViewToDraft);
  }
  const byKey = new Map(library.map((item) => [item.key, item]));
  const matched: DraftCategoryAttachment[] = [];
  const defs = [...(category.attributeDefinitions ?? [])].sort(
    (a: AttributeDefinition, b: AttributeDefinition) => a.sortOrder - b.sortOrder,
  );
  for (const def of defs) {
    const spec = byKey.get(def.key);
    if (!spec) continue;
    matched.push({
      attributeId: spec.id,
      key: spec.key,
      specLabel: spec.label,
      specType: spec.type,
      specPlaceholder: spec.placeholder,
      specOptions: spec.options,
      required: def.required,
      filterable: def.filterable,
      labelOverride: def.label !== spec.label ? def.label : '',
      placeholderOverride:
        def.placeholder && def.placeholder !== spec.placeholder
          ? def.placeholder
          : '',
    });
  }
  return matched;
}

type MarketplaceCategoryModalProps = {
  isOpen: boolean;
  onClose: () => void;
  category: AdminMarketplaceCategory | null;
  attributes?: MarketplaceAttributeItem[];
  submitting: boolean;
  onCreate: (payload: CreateMarketplaceCategoryPayload) => Promise<void>;
  onUpdate: (
    id: string,
    patch: UpdateMarketplaceCategoryPayload,
  ) => Promise<void>;
  onCreateAttribute?: (
    payload: CreateMarketplaceAttributePayload,
  ) => Promise<MarketplaceAttributeItem>;
};

/**
 * Create/Edit modal for marketplace categories using the shared Specification Library
 * multi-select picker and per-category overrides.
 */
export function MarketplaceCategoryModal({
  isOpen,
  onClose,
  category,
  attributes = [],
  submitting,
  onCreate,
  onUpdate,
  onCreateAttribute,
}: MarketplaceCategoryModalProps) {
  if (!isOpen) return null;

  return (
    <MarketplaceCategoryModalContent
      key={category?.id ?? 'create'}
      onClose={onClose}
      category={category}
      attributes={attributes}
      submitting={submitting}
      onCreate={onCreate}
      onUpdate={onUpdate}
      onCreateAttribute={onCreateAttribute}
    />
  );
}

function MarketplaceCategoryModalContent({
  onClose,
  category,
  attributes = [],
  submitting,
  onCreate,
  onUpdate,
  onCreateAttribute,
}: Omit<MarketplaceCategoryModalProps, 'isOpen'>) {
  const isEditing = Boolean(category);
  const isIdentityLocked = Boolean(category?.isSystem);

  const [label, setLabel] = useState(category?.label ?? '');
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(category));
  const [description, setDescription] = useState(category?.description ?? '');
  const [defaultProductType, setDefaultProductType] = useState<
    '' | 'physical' | 'service'
  >(category?.defaultProductType ?? '');
  const [sortOrderRaw, setSortOrderRaw] = useState(
    category ? String(category.sortOrder) : '10',
  );
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [selectedAttachments, setSelectedAttachments] = useState<
    DraftCategoryAttachment[]
  >(() => deriveInitialAttachments(category, attributes));
  const [formError, setFormError] = useState<string | null>(null);

  // Inline "+ New Specific" panel state (no nested modal or form tags)
  const [isNewSpecOpen, setIsNewSpecOpen] = useState(false);
  const [newSpecDraft, setNewSpecDraft] = useState<AttributeDraftRow>(() =>
    createEmptyAttributeDraft('inline-new-spec'),
  );
  const [newSpecKeyEdited, setNewSpecKeyEdited] = useState(false);
  const [newSpecError, setNewSpecError] = useState<string | null>(null);
  const [isCreatingSpec, setIsCreatingSpec] = useState(false);

  const handleLabelChange = (nextLabel: string) => {
    setFormError(null);
    setLabel(nextLabel);
    if (!isEditing && !slugEdited) {
      setSlug(suggestSlug(nextLabel));
    }
  };

  const handleToggleSpec = (spec: MarketplaceAttributeItem) => {
    setFormError(null);
    setSelectedAttachments((prev) => {
      const exists = prev.some((item) => item.attributeId === spec.id);
      if (exists) {
        return prev.filter((item) => item.attributeId !== spec.id);
      }
      if (prev.length >= MAX_DEFINITIONS_PER_CATEGORY) {
        setFormError(
          `Maximum of ${MAX_DEFINITIONS_PER_CATEGORY} specifications per category reached`,
        );
        return prev;
      }
      return [
        ...prev,
        {
          attributeId: spec.id,
          key: spec.key,
          specLabel: spec.label,
          specType: spec.type,
          specPlaceholder: spec.placeholder,
          specOptions: spec.options,
          required: spec.required,
          filterable: spec.filterable,
          labelOverride: '',
          placeholderOverride: '',
        },
      ];
    });
  };

  const handleChangeAttachment = (
    attributeId: string,
    patch: Partial<
      Pick<
        DraftCategoryAttachment,
        'required' | 'filterable' | 'labelOverride' | 'placeholderOverride'
      >
    >,
  ) => {
    setSelectedAttachments((prev) =>
      prev.map((item) =>
        item.attributeId === attributeId ? { ...item, ...patch } : item,
      ),
    );
  };

  const handleMoveAttachment = (index: number, direction: -1 | 1) => {
    setSelectedAttachments((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleNewSpecDraftChange = (next: AttributeDraftRow) => {
    if (next.key !== newSpecDraft.key) {
      setNewSpecKeyEdited(true);
    } else if (next.label !== newSpecDraft.label && !newSpecKeyEdited) {
      setNewSpecDraft({ ...next, key: suggestAttributeKey(next.label) });
      return;
    }
    setNewSpecDraft(next);
  };

  const handleSaveInlineNewSpec = async () => {
    if (!onCreateAttribute) return;
    setNewSpecError(null);

    const validated = validateAttributeDraft(newSpecDraft);
    if (validated.error || !validated.definition) {
      setNewSpecError(validated.error || 'Invalid specification definition');
      return;
    }

    const def = validated.definition;
    setIsCreatingSpec(true);
    try {
      const created = await onCreateAttribute({
        key: def.key,
        label: def.label,
        type: def.type,
        required: def.required,
        filterable: def.filterable,
        placeholder: def.placeholder ?? null,
        ...(def.defaultValue !== undefined
          ? { defaultValue: def.defaultValue }
          : {}),
        ...(def.integer !== undefined ? { integer: def.integer } : {}),
        ...(def.min !== undefined ? { min: def.min } : {}),
        ...(def.max !== undefined ? { max: def.max } : {}),
        ...(def.maxLength !== undefined ? { maxLength: def.maxLength } : {}),
        ...(def.options !== undefined ? { options: def.options } : {}),
      });

      setSelectedAttachments((prev) => {
        if (
          prev.some((item) => item.attributeId === created.id) ||
          prev.length >= MAX_DEFINITIONS_PER_CATEGORY
        ) {
          return prev;
        }
        return [
          ...prev,
          {
            attributeId: created.id,
            key: created.key,
            specLabel: created.label,
            specType: created.type,
            specPlaceholder: created.placeholder,
            specOptions: created.options,
            required: created.required,
            filterable: created.filterable,
            labelOverride: '',
            placeholderOverride: '',
          },
        ];
      });

      setIsNewSpecOpen(false);
      setNewSpecDraft(createEmptyAttributeDraft('inline-new-spec'));
      setNewSpecKeyEdited(false);
    } catch (err: unknown) {
      setNewSpecError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to create specification',
      );
    } finally {
      setIsCreatingSpec(false);
    }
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
    if (
      !isEditing &&
      (!trimmedSlug || trimmedSlug.length > 40 || !SLUG_REGEX.test(trimmedSlug))
    ) {
      setFormError(
        'Slug must use lowercase letters, numbers, and single hyphens (max 40 chars)',
      );
      return;
    }

    const sortOrder = Number(sortOrderRaw.trim());
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setFormError('Sort order must be a whole number (0 or greater)');
      return;
    }

    if (selectedAttachments.length > MAX_DEFINITIONS_PER_CATEGORY) {
      setFormError(
        `A category can attach at most ${MAX_DEFINITIONS_PER_CATEGORY} specifications`,
      );
      return;
    }

    const attachmentsPayload: CategoryAttributeAttachmentInput[] =
      selectedAttachments.map((att, idx) => ({
        attributeId: att.attributeId,
        required: att.required,
        filterableOverride: att.filterable,
        labelOverride: att.labelOverride.trim() || null,
        placeholderOverride: att.placeholderOverride.trim() || null,
        sortOrder: idx + 1,
      }));

    const normalizedDesc = description.trim() || null;
    const normalizedType = defaultProductType || null;

    try {
      if (category) {
        const patch: UpdateMarketplaceCategoryPayload = {
          label: trimmedLabel,
          description: normalizedDesc,
          sortOrder,
          attachments: attachmentsPayload,
          ...(!isIdentityLocked
            ? {
                defaultProductType: normalizedType,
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
          attachments: attachmentsPayload,
          sortOrder,
          isActive,
        });
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to save category',
      );
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      dismissible={false}
      size='lg'
      title={
        isEditing ? `Edit Category: ${category?.label}` : 'Add Marketplace Category'
      }
      subtitle={
        isEditing
          ? `Slug: ${category?.slug}`
          : 'Configure category details and select shared specifications for merchants.'
      }
      icon={<Tags className='h-5 w-5 text-purple-600' />}
      footer={
        <div className='flex w-full items-center justify-end gap-2'>
          <Button
            type='button'
            variant='ghost'
            onClick={onClose}
            disabled={submitting}
          >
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
        {isIdentityLocked && (
          <div className='flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900'>
            <Info className='h-4 w-4 text-blue-600 mt-0.5 shrink-0' />
            <span>
              Built-in system categories cannot be disabled, and their slug and
              default product type are locked. Attached specifications and overrides
              remain editable subject to active-listing safety guards.
            </span>
          </div>
        )}

        {isEditing && (category?.productCount ?? 0) > 0 && (
          <div className='flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900'>
            <AlertTriangle className='h-4 w-4 text-amber-600 mt-0.5 shrink-0' />
            <span>
              {category?.productCount} existing listing
              {category?.productCount === 1 ? '' : 's'} currently use this category.
              Detaching specs or making specs required is blocked while listings exist.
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
            <label
              htmlFor='category-label-input'
              className='block text-xs font-medium text-gray-700 mb-1'
            >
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
            <label
              htmlFor='category-slug-input'
              className='block text-xs font-medium text-gray-700 mb-1'
            >
              URL Slug <span className='text-red-500'>*</span>
            </label>
            <input
              id='category-slug-input'
              type='text'
              value={slug}
              disabled={isEditing}
              onChange={(e) => {
                setFormError(null);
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
          <label
            htmlFor='category-desc-input'
            className='block text-xs font-medium text-gray-700 mb-1'
          >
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
            <label
              htmlFor='category-type-select'
              className='block text-xs font-medium text-gray-700 mb-1'
            >
              Default Product Type
            </label>
            <select
              id='category-type-select'
              value={defaultProductType}
              disabled={isIdentityLocked}
              onChange={(e) =>
                setDefaultProductType(
                  e.target.value as '' | 'physical' | 'service',
                )
              }
              className='w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100'
            >
              <option value=''>Merchant decides</option>
              <option value='physical'>Physical</option>
              <option value='service'>Service</option>
            </select>
          </div>

          <div>
            <label
              htmlFor='category-sort-input'
              className='block text-xs font-medium text-gray-700 mb-1'
            >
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
              disabled={isIdentityLocked}
              onChange={(e) => setIsActive(e.target.checked)}
              className='h-4 w-4 rounded text-purple-600'
            />
            <span>Active category</span>
          </label>
        </div>

        {isNewSpecOpen && (
          <div className='rounded-lg border border-purple-200 bg-purple-50/40 p-3 space-y-3'>
            <div className='flex items-center justify-between gap-2'>
              <span className='text-xs font-semibold text-purple-900'>
                Create New Shared Specification
              </span>
              <button
                type='button'
                onClick={() => {
                  setIsNewSpecOpen(false);
                  setNewSpecError(null);
                }}
                disabled={isCreatingSpec}
                className='text-xs text-gray-500 hover:text-gray-700'
              >
                Cancel
              </button>
            </div>

            {newSpecError && (
              <div
                role='alert'
                className='rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700'
              >
                {newSpecError}
              </div>
            )}

            <AttributeDefinitionRow
              row={newSpecDraft}
              disabled={isCreatingSpec}
              hideHeaderRemove
              onChange={handleNewSpecDraftChange}
            />

            <div className='flex justify-end gap-2'>
              <Button
                type='button'
                size='sm'
                variant='secondary'
                disabled={isCreatingSpec}
                onClick={() => {
                  setIsNewSpecOpen(false);
                  setNewSpecError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type='button'
                size='sm'
                variant='primary'
                isLoading={isCreatingSpec}
                disabled={isCreatingSpec}
                onClick={() => {
                  void handleSaveInlineNewSpec();
                }}
              >
                Create &amp; Attach Specific
              </Button>
            </div>
          </div>
        )}

        <SpecMultiSelectPicker
          attributes={attributes}
          selected={selectedAttachments}
          maxSelections={MAX_DEFINITIONS_PER_CATEGORY}
          disabled={submitting}
          onToggleSpec={handleToggleSpec}
          onChangeAttachment={handleChangeAttachment}
          onMoveAttachment={handleMoveAttachment}
          onOpenCreateNewSpec={
            onCreateAttribute
              ? () => {
                  setFormError(null);
                  setNewSpecError(null);
                  setIsNewSpecOpen(true);
                }
              : undefined
          }
        />
      </form>
    </Modal>
  );
}
