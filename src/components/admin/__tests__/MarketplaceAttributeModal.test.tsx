import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MarketplaceAttributeModal } from '../MarketplaceAttributeModal';
import { MarketplaceAttributesSection } from '../MarketplaceAttributesSection';
import type {
  AdminMarketplaceCategory,
  MarketplaceAttributeItem,
} from '@/types/index.ts';

const sampleCategories: AdminMarketplaceCategory[] = [
  {
    id: 'cat-phones',
    slug: 'phones',
    label: 'Phones',
    description: null,
    defaultProductType: 'physical',
    attributeDefinitions: [],
    sortOrder: 1,
    isActive: true,
    isSystem: false,
    productCount: 7,
    createdAt: '',
    updatedAt: '',
  },
];

const sampleAttr: MarketplaceAttributeItem = {
  id: 'attr-storage',
  key: 'storage',
  label: 'Storage Capacity',
  type: 'select',
  required: false,
  integer: null,
  min: null,
  max: null,
  maxLength: null,
  options: ['64GB', '128GB'],
  placeholder: null,
  defaultValue: '128GB',
  filterable: true,
  isActive: true,
  attachedCategories: [{ id: 'cat-phones', slug: 'phones', label: 'Phones', isSystem: false }],
  createdAt: '',
  updatedAt: '',
};

describe('MarketplaceAttributeModal & MarketplaceAttributesSection', () => {
  it('auto-suggests camelCase key on create, locks key/type on edit, and shows impact banner', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <MarketplaceAttributeModal
        isOpen
        onClose={vi.fn()}
        attribute={null}
        categories={sampleCategories}
        submitting={false}
        onCreate={onCreate}
        onUpdate={onUpdate}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Display Label/i), {
      target: { value: 'Screen Size Inches' },
    });
    expect(screen.getByLabelText(/Field Key/i)).toHaveValue('screenSizeInches');

    fireEvent.click(screen.getByRole('button', { name: 'Create Specification' }));
    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'screenSizeInches',
          label: 'Screen Size Inches',
          type: 'text',
        }),
      );
    });

    rerender(
      <MarketplaceAttributeModal
        isOpen
        onClose={vi.fn()}
        attribute={sampleAttr}
        categories={sampleCategories}
        submitting={false}
        onCreate={onCreate}
        onUpdate={onUpdate}
      />,
    );

    expect(screen.getByLabelText(/Field Key/i)).toBeDisabled();
    expect(screen.getByLabelText(/Field Type/i)).toBeDisabled();
    expect(screen.getByText(/Used by 1 category \(Phones\) covering 7 existing listings/i)).toBeInTheDocument();
  });

  it('filters library specs by search query and triggers edit/archive handlers', () => {
    const onOpenEdit = vi.fn();
    const onToggleArchive = vi.fn();

    render(
      <MarketplaceAttributesSection
        attributes={[
          sampleAttr,
          {
            ...sampleAttr,
            id: 'attr-ram',
            key: 'ramSize',
            label: 'RAM Memory',
            type: 'text',
            options: null,
            attachedCategories: [],
          },
        ]}
        loading={false}
        error={null}
        togglingId={null}
        onRetry={vi.fn()}
        onOpenCreate={vi.fn()}
        onOpenEdit={onOpenEdit}
        onToggleArchive={onToggleArchive}
      />,
    );

    expect(screen.getByText('Used in:')).toBeInTheDocument();
    expect(screen.getByText('Phones')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Search specification library/i), {
      target: { value: 'ram' },
    });
    expect(screen.queryByText('Storage Capacity')).not.toBeInTheDocument();
    expect(screen.getByText('RAM Memory')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit specification RAM Memory' }));
    expect(onOpenEdit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Archive specification RAM Memory' }));
    expect(onToggleArchive).toHaveBeenCalledTimes(1);
  });
});
