import { Lock, Pencil, Plus, Power, Tags } from 'lucide-react';

import Button from '@/components/ui/Button.tsx';
import { TableSkeleton } from '@/components/ui/Skeleton.tsx';
import { Panel, PanelEmpty, PanelHeader } from '@/pages/admin/shared/Panel.tsx';
import StatusPill from '@/pages/admin/shared/StatusPill.tsx';
import type { AdminMarketplaceCategory } from '@/types/index.ts';

type MarketplaceCategoriesSectionProps = {
  categories: AdminMarketplaceCategory[];
  loading: boolean;
  error: string | null;
  togglingId: string | null;
  onRetry: () => void;
  onOpenCreate: () => void;
  onOpenEdit: (category: AdminMarketplaceCategory) => void;
  onToggleActive: (category: AdminMarketplaceCategory) => void;
};

/**
 * Admin table panel listing built-in and custom marketplace categories with
 * specification chips, live product counts, and create/edit/toggle controls.
 */
export function MarketplaceCategoriesSection({
  categories,
  loading,
  error,
  togglingId,
  onRetry,
  onOpenCreate,
  onOpenEdit,
  onToggleActive,
}: MarketplaceCategoriesSectionProps) {
  if (loading && categories.length === 0) {
    return <TableSkeleton rows={5} columns={4} />;
  }

  if (error && categories.length === 0) {
    return (
      <Panel>
        <div className='p-6 text-center space-y-3'>
          <p className='text-sm text-red-600'>{error}</p>
          <Button type='button' size='sm' variant='secondary' onClick={onRetry}>
            Retry
          </Button>
        </div>
      </Panel>
    );
  }

  return (
    <Panel>
      <PanelHeader
        title={`Marketplace Categories (${categories.length})`}
        hint='Configure catalog categories and specification fields used across the storefront and merchant portal.'
        actions={
          <Button type='button' size='sm' variant='primary' onClick={onOpenCreate}>
            <Plus className='h-3.5 w-3.5' />
            <span>Add Category</span>
          </Button>
        }
      />

      {categories.length === 0 ? (
        <PanelEmpty
          icon={Tags}
          title='No Categories Configured'
          hint='Add a marketplace category to start organizing products.'
        />
      ) : (
        <div className='divide-y divide-gray-100'>
          {categories.map((cat) => (
            <div
              key={cat.id}
              className='flex flex-col md:flex-row md:items-center justify-between gap-4 px-4 py-3.5 hover:bg-gray-50/70 transition-colors'
            >
              <div className='space-y-1.5 min-w-0 flex-1'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-sm font-semibold text-gray-900'>
                    {cat.label}
                  </span>
                  <span className='rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600'>
                    {cat.slug}
                  </span>
                  {cat.isSystem ? (
                    <span className='inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700'>
                      <Lock className='h-3 w-3' />
                      System
                    </span>
                  ) : (
                    <span className='rounded bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700'>
                      Custom
                    </span>
                  )}
                  <StatusPill tone={cat.isActive ? 'success' : 'neutral'}>
                    {cat.isActive ? 'Active' : 'Inactive'}
                  </StatusPill>
                  {cat.defaultProductType && (
                    <span className='rounded bg-gray-100 px-2 py-0.5 text-[11px] capitalize text-gray-700'>
                      Default: {cat.defaultProductType}
                    </span>
                  )}
                </div>

                {cat.description && (
                  <p className='text-xs text-gray-500 line-clamp-1'>{cat.description}</p>
                )}

                <div className='flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500'>
                  <span>Order #{cat.sortOrder}</span>
                  <span>•</span>
                  <span>
                    {cat.productCount} listing{cat.productCount === 1 ? '' : 's'}
                  </span>
                  {(cat.attributeDefinitions ?? []).length > 0 && (
                    <>
                      <span>•</span>
                      {(cat.attributeDefinitions ?? []).map((def) => (
                        <span
                          key={def.key}
                          className='rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] text-gray-700'
                        >
                          {def.label}
                          {def.required ? ' *' : ''} ({def.type})
                        </span>
                      ))}
                    </>
                  )}
                </div>
              </div>

              <div className='flex items-center gap-2 shrink-0'>
                <Button
                  type='button'
                  size='sm'
                  variant='secondary'
                  onClick={() => onOpenEdit(cat)}
                  aria-label={`Edit ${cat.label}`}
                >
                  <Pencil className='h-3.5 w-3.5' />
                  <span>Edit</span>
                </Button>

                {!cat.isSystem && (
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    disabled={togglingId === cat.id}
                    isLoading={togglingId === cat.id}
                    onClick={() => onToggleActive(cat)}
                  >
                    <Power className='h-3.5 w-3.5' />
                    <span>{cat.isActive ? 'Disable' : 'Enable'}</span>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
