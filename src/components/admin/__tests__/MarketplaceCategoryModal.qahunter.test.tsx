import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MarketplaceCategoryModal } from '../MarketplaceCategoryModal';
import type {
  AdminMarketplaceCategory,
  MarketplaceAttributeItem,
} from '@/types/index.ts';

const libraryFixtures: MarketplaceAttributeItem[] = [
  {
    id: 'attr-brand',
    key: 'brand',
    label: 'Brand',
    type: 'text',
    required: true,
    integer: null,
    min: null,
    max: null,
    maxLength: 100,
    options: null,
    placeholder: 'e.g. Samsung, Apple',
    defaultValue: null,
    filterable: true,
    isActive: true,
    attachedCategories: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'attr-color',
    key: 'color',
    label: 'Color',
    type: 'text',
    required: false,
    integer: null,
    min: null,
    max: null,
    maxLength: 50,
    options: null,
    placeholder: 'e.g. Black',
    defaultValue: null,
    filterable: false,
    isActive: true,
    attachedCategories: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

describe('QA Hunter: MarketplaceCategoryModal UI & Adversarial Boundaries', () => {
  it('enforces client-side validation on bad slugs and inline New Specific bounds, and creates-and-attaches new spec cleanly', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const createdWattage: MarketplaceAttributeItem = {
      id: 'attr-wattage',
      key: 'wattage',
      label: 'Wattage',
      type: 'select',
      required: false,
      integer: null,
      min: null,
      max: null,
      maxLength: null,
      options: ['100W', '200W'],
      placeholder: null,
      defaultValue: '200W',
      filterable: false,
      isActive: true,
      attachedCategories: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const onCreateAttribute = vi.fn().mockResolvedValue(createdWattage);

    render(
      <MarketplaceCategoryModal
        isOpen
        onClose={vi.fn()}
        category={null}
        attributes={libraryFixtures}
        submitting={false}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onCreateAttribute={onCreateAttribute}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Category Label/i), {
      target: { value: 'Solar Panels' },
    });
    // Force an invalid uppercase/underscore slug
    fireEvent.change(screen.getByLabelText(/URL Slug/i), {
      target: { value: 'Solar_Bad!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/lowercase letters, numbers/i);
    expect(onCreate).not.toHaveBeenCalled();

    // Fix slug, open inline New Specific creator, and test adversarial validation
    fireEvent.change(screen.getByLabelText(/URL Slug/i), {
      target: { value: 'solar-panels' },
    });
    fireEvent.click(screen.getByRole('button', { name: /New Specific/i }));

    fireEvent.change(screen.getByLabelText(/Display Label/i), { target: { value: 'Wattage' } });
    fireEvent.change(screen.getByLabelText(/Field Key/i), { target: { value: '__proto__' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & Attach Specific/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/lowercase letter/i);
    expect(onCreateAttribute).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Field Key/i), { target: { value: 'wattage' } });
    fireEvent.change(screen.getByLabelText(/Field Type/i), { target: { value: 'number' } });
    fireEvent.change(screen.getByLabelText(/Minimum Value/i), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/Maximum Value/i), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & Attach Specific/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/minimum value cannot exceed maximum/i);
    expect(onCreateAttribute).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Field Type/i), { target: { value: 'select' } });
    fireEvent.change(screen.getByLabelText(/Options/i), { target: { value: 'OnlyOne' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & Attach Specific/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/between 2 and 30 unique options/i);

    fireEvent.change(screen.getByLabelText(/Options/i), { target: { value: '100W, 200W' } });
    fireEvent.change(screen.getByLabelText(/Default Value/i), { target: { value: '999W' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & Attach Specific/i }));
    expect(await screen.findByText(/must match one of the options/i)).toBeInTheDocument();
    expect(onCreateAttribute).not.toHaveBeenCalled();

    // Fix defaultValue and save inline specific
    fireEvent.change(screen.getByLabelText(/Default Value/i), { target: { value: '200W' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & Attach Specific/i }));

    await waitFor(() => {
      expect(onCreateAttribute).toHaveBeenCalledTimes(1);
    });

    // Also multi-select an existing spec (`Brand`) from checklist
    fireEvent.click(screen.getByLabelText(/Brand/i));
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          slug: 'solar-panels',
          attachments: [
            expect.objectContaining({ attributeId: 'attr-wattage', sortOrder: 1 }),
            expect.objectContaining({ attributeId: 'attr-brand', sortOrder: 2 }),
          ],
        }),
      );
    });
  });

  it('escapes HTML/XSS labels harmlessly, preserves system identity locks while allowing system attachments, and resets on remount', () => {
    const xssCat: AdminMarketplaceCategory = {
      id: 'cat-xss',
      slug: 'xss-check',
      label: '<img src=x onerror="alert(1)"> & Safe',
      description: '<script>window.__xss=true</script>',
      defaultProductType: null,
      attributeDefinitions: [],
      attachments: [],
      sortOrder: 5,
      isActive: true,
      isSystem: true,
      productCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { rerender, container } = render(
      <MarketplaceCategoryModal
        isOpen
        onClose={vi.fn()}
        category={xssCat}
        attributes={libraryFixtures}
        submitting={false}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('script')).toHaveLength(0);
    // System category locks identity fields, but multi-select picker stays interactive per Q1
    expect(screen.getByLabelText(/URL Slug/i)).toBeDisabled();
    expect(screen.getByLabelText(/Default Product Type/i)).toBeDisabled();
    expect(screen.getByLabelText(/Active category/i)).toBeDisabled();
    expect(screen.getByLabelText(/Brand/i)).not.toBeDisabled();

    // Closing and opening in create mode remounts cleanly without leaking edit state
    rerender(
      <MarketplaceCategoryModal
        isOpen={false}
        onClose={vi.fn()}
        category={xssCat}
        attributes={libraryFixtures}
        submitting={false}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
      />,
    );
    rerender(
      <MarketplaceCategoryModal
        isOpen
        onClose={vi.fn()}
        category={null}
        attributes={libraryFixtures}
        submitting={false}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/Category Label/i)).toHaveValue('');
    expect(screen.getByLabelText(/URL Slug/i)).toHaveValue('');
    expect(screen.getByLabelText(/URL Slug/i)).not.toBeDisabled();
  });

  it('preserves and updates per-category overrides and attachment order during edit PATCH', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const catWithAttachments: AdminMarketplaceCategory = {
      id: 'cat-overrides',
      slug: 'furniture-custom',
      label: 'Furniture Custom',
      description: null,
      defaultProductType: 'physical',
      sortOrder: 9,
      isActive: true,
      isSystem: false,
      productCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      attributeDefinitions: [],
      attachments: [
        {
          attributeId: 'attr-brand',
          key: 'brand',
          required: false,
          requiredOverride: false,
          labelOverride: 'Manufacturer',
          placeholderOverride: 'Custom Maker',
          filterableOverride: true,
          sortOrder: 1,
          specLabel: 'Brand',
          specType: 'text',
          specRequired: true,
          specPlaceholder: 'e.g. Samsung, Apple',
          specFilterable: true,
          specIsActive: true,
        },
        {
          attributeId: 'attr-color',
          key: 'color',
          required: false,
          requiredOverride: null,
          labelOverride: null,
          placeholderOverride: null,
          filterableOverride: null,
          sortOrder: 2,
          specLabel: 'Color',
          specType: 'text',
          specRequired: false,
          specPlaceholder: 'e.g. Black',
          specFilterable: false,
          specIsActive: true,
        },
      ],
    };

    render(
      <MarketplaceCategoryModal
        isOpen
        onClose={vi.fn()}
        category={catWithAttachments}
        attributes={libraryFixtures}
        submitting={false}
        onCreate={vi.fn()}
        onUpdate={onUpdate}
      />,
    );

    // Move Color up above Brand and mark Color filterable for this category
    fireEvent.click(screen.getByRole('button', { name: 'Move Color up' }));
    fireEvent.click(screen.getByLabelText('Filterable Color'));
    fireEvent.click(screen.getByRole('button', { name: 'Save Category' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith(
      'cat-overrides',
      expect.objectContaining({
        attachments: [
          expect.objectContaining({
            attributeId: 'attr-color',
            filterableOverride: true,
            sortOrder: 1,
          }),
          expect.objectContaining({
            attributeId: 'attr-brand',
            required: false,
            labelOverride: 'Manufacturer',
            placeholderOverride: 'Custom Maker',
            sortOrder: 2,
          }),
        ],
      }),
    );
  });
});
