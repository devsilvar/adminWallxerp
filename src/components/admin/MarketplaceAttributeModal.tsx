import { useState, type FormEvent } from 'react';
import { AlertTriangle, Info, SlidersHorizontal } from 'lucide-react';

import Button from '@/components/ui/Button.tsx';
import Modal from '@/components/ui/Modal.tsx';
import { AttributeDefinitionRow } from '@/components/admin/AttributeDefinitionRow.tsx';
import {
  attributeItemToDraftRow,
  createEmptyAttributeDraft,
  suggestAttributeKey,
  validateAttributeDraft,
  type AttributeDraftRow,
} from '@/services/marketplaceCategories.ts';
import type {
  AdminMarketplaceCategory,
  CreateMarketplaceAttributePayload,
  MarketplaceAttributeItem,
  UpdateMarketplaceAttributePayload,
} from '@/types/index.ts';

const FORM_ID = 'admin-marketplace-attribute-form';

type MarketplaceAttributeModalProps = {
  isOpen: boolean;
  onClose: () => void;
  attribute: MarketplaceAttributeItem | null;
  categories: AdminMarketplaceCategory[];
  submitting: boolean;
  onCreate: (payload: CreateMarketplaceAttributePayload) => Promise<void>;
  onUpdate: (
    id: string,
    patch: UpdateMarketplaceAttributePayload,
  ) => Promise<void>;
};

/**
 * Create/Edit modal for a shared specification definition in the admin library.
 */
export function MarketplaceAttributeModal({
  isOpen,
  onClose,
  attribute,
  categories,
  submitting,
  onCreate,
  onUpdate,
}: MarketplaceAttributeModalProps) {
  if (!isOpen) return null;

  return (
    <MarketplaceAttributeModalContent
      key={attribute?.id ?? 'create-attribute'}
      onClose={onClose}
      attribute={attribute}
      categories={categories}
      submitting={submitting}
      onCreate={onCreate}
      onUpdate={onUpdate}
    />
  );
}

function MarketplaceAttributeModalContent({
  onClose,
  attribute,
  categories,
  submitting,
  onCreate,
  onUpdate,
}: Omit<MarketplaceAttributeModalProps, 'isOpen'>) {
  const isEditing = Boolean(attribute);

  const [draft, setDraft] = useState<AttributeDraftRow>(() =>
    attribute ? attributeItemToDraftRow(attribute) : createEmptyAttributeDraft(),
  );
  const [keyEdited, setKeyEdited] = useState(Boolean(attribute));
  const [formError, setFormError] = useState<string | null>(null);

  const attachedIds = new Set(
    (attribute?.attachedCategories ?? []).map((c) => c.id),
  );
  const attachedWithCounts = categories.filter((c) => attachedIds.has(c.id));
  const totalAttachedListings = attachedWithCounts.reduce(
    (sum, cat) => sum + cat.productCount,
    0,
  );

  const handleDraftChange = (next: AttributeDraftRow) => {
    if (!isEditing) {
      if (next.key !== draft.key) {
        setKeyEdited(true);
      } else if (next.label !== draft.label && !keyEdited) {
        setDraft({ ...next, key: suggestAttributeKey(next.label) });
        return;
      }
    }
    setDraft(next);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validated = validateAttributeDraft(draft);
    if (validated.error || !validated.definition) {
      setFormError(validated.error || 'Invalid specification definition');
      return;
    }

    const def = validated.definition;

    try {
      if (attribute) {
        const patch: UpdateMarketplaceAttributePayload = {
          label: def.label,
          required: def.required,
          filterable: def.filterable,
          placeholder: def.placeholder ?? null,
          defaultValue: def.defaultValue !== undefined ? def.defaultValue : null,
          ...(def.type === 'text'
            ? { maxLength: def.maxLength ?? null }
            : {}),
          ...(def.type === 'number'
            ? {
                integer: Boolean(def.integer),
                min: def.min ?? null,
                max: def.max ?? null,
              }
            : {}),
          ...(def.type === 'select' ? { options: def.options ?? [] } : {}),
        };
        await onUpdate(attribute.id, patch);
      } else {
        await onCreate({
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
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to save specification',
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
        isEditing
          ? `Edit Specification: ${attribute?.label}`
          : 'Create Shared Specification'
      }
      subtitle={
        isEditing
          ? `Key: ${attribute?.key} · Type: ${attribute?.type}`
          : 'Define a reusable specification that can be attached across multiple categories.'
      }
      icon={<SlidersHorizontal className='h-5 w-5 text-purple-600' />}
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
            {isEditing ? 'Save Specification' : 'Create Specification'}
          </Button>
        </div>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className='space-y-4'>
        {isEditing && (attribute?.attachedCategories.length ?? 0) > 0 && (
          <div
            className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
              totalAttachedListings > 0
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-blue-200 bg-blue-50 text-blue-900'
            }`}
          >
            {totalAttachedListings > 0 ? (
              <AlertTriangle className='h-4 w-4 text-amber-600 mt-0.5 shrink-0' />
            ) : (
              <Info className='h-4 w-4 text-blue-600 mt-0.5 shrink-0' />
            )}
            <span>
              Used by {attribute?.attachedCategories.length} categor
              {attribute?.attachedCategories.length === 1 ? 'y' : 'ies'} (
              {attribute?.attachedCategories.map((c) => c.label).join(', ')})
              {totalAttachedListings > 0
                ? ` covering ${totalAttachedListings} existing listing${totalAttachedListings === 1 ? '' : 's'}. Additive updates propagate automatically; removing options or narrowing bounds is blocked while products use it.`
                : '. Updates to label, options, placeholder, and limits propagate automatically.'}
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

        <AttributeDefinitionRow
          row={draft}
          disabled={submitting}
          lockKeyAndType={isEditing}
          hideHeaderRemove
          onChange={handleDraftChange}
        />
      </form>
    </Modal>
  );
}
