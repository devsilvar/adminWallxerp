import { useState } from 'react';
import { Archive, Pencil, Plus, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';

import Button from '@/components/ui/Button.tsx';
import { TableSkeleton } from '@/components/ui/Skeleton.tsx';
import { Panel, PanelEmpty, PanelHeader } from '@/pages/admin/shared/Panel.tsx';
import StatusPill from '@/pages/admin/shared/StatusPill.tsx';
import type { MarketplaceAttributeItem } from '@/types/index.ts';

type MarketplaceAttributesSectionProps = {
  attributes: MarketplaceAttributeItem[];
  loading: boolean;
  error: string | null;
  togglingId: string | null;
  onRetry: () => void;
  onOpenCreate: () => void;
  onOpenEdit: (attribute: MarketplaceAttributeItem) => void;
  onToggleArchive: (attribute: MarketplaceAttributeItem) => void;
};

/**
 * Shared Specification Library manager inside Admin Marketplace Categories tab.
 */
export function MarketplaceAttributesSection({
  attributes,
  loading,
  error,
  togglingId,
  onRetry,
  onOpenCreate,
  onOpenEdit,
  onToggleArchive,
}: MarketplaceAttributesSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');

  if (loading && attributes.length === 0) {
    return <TableSkeleton rows={5} columns={4} />;
  }

  if (error && attributes.length === 0) {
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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = normalizedQuery
    ? attributes.filter(
        (attr) =>
          attr.label.toLowerCase().includes(normalizedQuery) ||
          attr.key.toLowerCase().includes(normalizedQuery),
      )
    : attributes;

  return (
    <Panel>
      <PanelHeader
        title={`Specification Library (${attributes.length})`}
        hint='Define reusable product specifications once and attach them across multiple categories.'
        actions={
          <Button type='button' size='sm' variant='primary' onClick={onOpenCreate}>
            <Plus className='h-3.5 w-3.5' />
            <span>New Specification</span>
          </Button>
        }
      />

      <div className='px-4 py-3 border-b border-gray-100 bg-gray-50/50'>
        <div className='relative max-w-sm'>
          <Search className='h-4 w-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none' />
          <input
            type='text'
            aria-label='Search specification library'
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder='Filter specs by label or key...'
            className='w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500'
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <PanelEmpty
          icon={SlidersHorizontal}
          title={
            normalizedQuery
              ? 'No Matching Specifications'
              : 'No Shared Specifications Yet'
          }
          hint={
            normalizedQuery
              ? 'Try another key or display label search term.'
              : 'Create your first reusable specification for categories to attach.'
          }
        />
      ) : (
        <div className='divide-y divide-gray-100'>
          {filtered.map((attr) => (
            <div
              key={attr.id}
              className='flex flex-col md:flex-row md:items-center justify-between gap-4 px-4 py-3.5 hover:bg-gray-50/70 transition-colors'
            >
              <div className='space-y-1.5 min-w-0 flex-1'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-sm font-semibold text-gray-900'>
                    {attr.label}
                  </span>
                  <span className='rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600'>
                    {attr.key}
                  </span>
                  <span className='rounded bg-purple-50 px-2 py-0.5 text-[11px] font-medium capitalize text-purple-700'>
                    {attr.type}
                  </span>
                  <StatusPill tone={attr.isActive ? 'success' : 'neutral'}>
                    {attr.isActive ? 'Active' : 'Archived'}
                  </StatusPill>
                  {attr.required && (
                    <span className='rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-800'>
                      Default: Required
                    </span>
                  )}
                  {attr.filterable && (
                    <span className='rounded bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-700'>
                      Filterable
                    </span>
                  )}
                </div>

                {attr.type === 'select' && Array.isArray(attr.options) && attr.options.length > 0 && (
                  <p className='text-xs text-gray-500 truncate'>
                    Options: {attr.options.join(', ')}
                  </p>
                )}

                <div className='flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500'>
                  {attr.attachedCategories.length === 0 ? (
                    <span>Not attached to any category yet</span>
                  ) : (
                    <>
                      <span>Used in:</span>
                      {attr.attachedCategories.map((cat) => (
                        <span
                          key={cat.id}
                          className='rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] text-gray-700'
                        >
                          {cat.label}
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
                  onClick={() => onOpenEdit(attr)}
                  aria-label={`Edit specification ${attr.label}`}
                >
                  <Pencil className='h-3.5 w-3.5' />
                  <span>Edit</span>
                </Button>

                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  disabled={togglingId === attr.id}
                  isLoading={togglingId === attr.id}
                  onClick={() => onToggleArchive(attr)}
                  aria-label={`${attr.isActive ? 'Archive' : 'Restore'} specification ${attr.label}`}
                >
                  {attr.isActive ? (
                    <>
                      <Archive className='h-3.5 w-3.5' />
                      <span>Archive</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className='h-3.5 w-3.5' />
                      <span>Restore</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
