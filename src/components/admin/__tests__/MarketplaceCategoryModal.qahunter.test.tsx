import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MarketplaceCategoryModal } from '../MarketplaceCategoryModal';
import type { AdminMarketplaceCategory } from '@/types/index.ts';

describe('QA Hunter: MarketplaceCategoryModal UI & Adversarial Boundaries', () => {
  it('enforces client-side validation on bad slugs, min>max, select<2 options, mismatched select defaultValue, and reserved keys', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn().mockResolvedValue(undefined);

    render(
      <MarketplaceCategoryModal
        isOpen
        onClose={vi.fn()}
        category={null}
        submitting={false}
        onCreate={onCreate}
        onUpdate={onUpdate}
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

    // Fix slug, add number definition with min > max
    fireEvent.change(screen.getByLabelText(/URL Slug/i), {
      target: { value: 'solar-panels' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Specification/i }));
    fireEvent.change(screen.getByLabelText(/Display Label/i), { target: { value: 'Wattage' } });
    fireEvent.change(screen.getByLabelText(/Field Key/i), { target: { value: '__proto__' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/key must start with a lowercase letter/i);
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Field Key/i), { target: { value: 'wattage' } });
    fireEvent.change(screen.getByLabelText(/Field Type/i), { target: { value: 'number' } });
    fireEvent.change(screen.getByLabelText(/Minimum Value/i), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/Maximum Value/i), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/minimum value cannot exceed maximum/i);
    expect(onCreate).not.toHaveBeenCalled();

    // Switch to select with <2 options
    fireEvent.change(screen.getByLabelText(/Field Type/i), { target: { value: 'select' } });
    fireEvent.change(screen.getByLabelText(/Options/i), { target: { value: 'OnlyOne' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/between 2 and 30 unique options/i);

    // Mismatched defaultValue
    fireEvent.change(screen.getByLabelText(/Options/i), { target: { value: '100W, 200W' } });
    fireEvent.change(screen.getByLabelText(/Default Value/i), { target: { value: '999W' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/must match one of the options/i);
    expect(onCreate).not.toHaveBeenCalled();

    // Valid submit succeeds cleanly
    fireEvent.change(screen.getByLabelText(/Default Value/i), { target: { value: '200W' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Category' }));
    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledTimes(1);
    });
  });

  it('escapes HTML/XSS labels harmlessly, disables submit while submitting, and resets clean via keyed remount', () => {
    const xssCat: AdminMarketplaceCategory = {
      id: 'cat-xss',
      slug: 'xss-check',
      label: '<img src=x onerror="alert(1)"> & Safe',
      description: '<script>window.__xss=true</script>',
      defaultProductType: null,
      attributeDefinitions: [],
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
        submitting={true}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
      />,
    );

    // Script/img HTML from data must not become active script tags in DOM
    expect(container.querySelectorAll('script')).toHaveLength(0);
    expect(screen.getByRole('button', { name: /Save Category/i })).toBeDisabled();
    expect(screen.getByLabelText(/URL Slug/i)).toBeDisabled();
    expect(screen.getByLabelText(/Active category/i)).toBeDisabled();

    // Closing and opening in create mode remounts cleanly without leaking edit state
    rerender(
      <MarketplaceCategoryModal
        isOpen={false}
        onClose={vi.fn()}
        category={xssCat}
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
        submitting={false}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/Category Label/i)).toHaveValue('');
    expect(screen.getByLabelText(/URL Slug/i)).toHaveValue('');
    expect(screen.getByLabelText(/URL Slug/i)).not.toBeDisabled();
  });

  it('BUG-1 regression: preserves existing text and number defaultValue fields during edit PATCH', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const catWithDefaults: AdminMarketplaceCategory = {
      id: 'cat-defaults',
      slug: 'defaults-cat',
      label: 'Defaults Cat',
      description: null,
      defaultProductType: null,
      sortOrder: 9,
      isActive: true,
      isSystem: false,
      productCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      attributeDefinitions: [
        {
          key: 'origin',
          label: 'Country of Origin',
          type: 'text',
          required: false,
          defaultValue: 'Nigeria',
          filterable: false,
          sortOrder: 1,
        },
        {
          key: 'warrantyMonths',
          label: 'Warranty',
          type: 'number',
          required: false,
          integer: true,
          defaultValue: 12,
          filterable: false,
          sortOrder: 2,
        },
      ],
    };

    render(
      <MarketplaceCategoryModal
        isOpen
        onClose={vi.fn()}
        category={catWithDefaults}
        submitting={false}
        onCreate={vi.fn()}
        onUpdate={onUpdate}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Category Label/i), {
      target: { value: 'Defaults Cat Updated' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Category' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith(
      'cat-defaults',
      expect.objectContaining({
        attributeDefinitions: [
          expect.objectContaining({ key: 'origin', defaultValue: 'Nigeria' }),
          expect.objectContaining({ key: 'warrantyMonths', defaultValue: 12 }),
        ],
      }),
    );
  });
});
