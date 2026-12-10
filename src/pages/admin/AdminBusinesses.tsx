import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, FileText, Search, TrendingUp, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { TableSkeleton } from '@/components/ui/Skeleton.tsx';
import { usePaginationTransition } from '@/hooks/usePaginationTransition';
import api from '@/lib/axios.ts';
import type { AdminBusiness, Pagination } from '@/types/index.ts';

import { formatCount, formatDate } from './shared/format';
import PageHeader from './shared/PageHeader';
import PaginationBar from './shared/Pagination';
import { Panel, PanelEmpty } from './shared/Panel';
import StatusPill from './shared/StatusPill';

type BusinessFilter = 'all' | 'active' | 'inactive';

const SEARCH_DEBOUNCE_MS = 300;
const BUSINESSES_PAGE_LIMIT = 15;

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const response = (err as { response?: { data?: { error?: { message?: string } } } }).response;
    if (response?.data?.error?.message) return response.data.error.message;
  }
  return fallback;
}

export default function AdminBusinesses() {
  const navigate = useNavigate();
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState<BusinessFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const hasLoadedOnceRef = useRef(false);
  const { isPageLoading, pendingPage, start, finish } = usePaginationTransition();

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed === search) return;
      if (hasLoadedOnceRef.current) start(1);
      setSearch(trimmed);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, search, start]);

  useEffect(() => {
    let cancelled = false;
    const params: Record<string, unknown> = { page, limit: BUSINESSES_PAGE_LIMIT };
    if (filterStatus !== 'all') {
      params.ownerActive = filterStatus === 'active';
    }
    if (search) {
      params.search = search;
    }

    api
      .get('/admin/businesses', { params })
      .then((r) => {
        if (cancelled) return;
        setBusinesses(r.data.data as AdminBusiness[]);
        setPagination(r.data.pagination);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        toast.error(getApiErrorMessage(err, 'Failed to load businesses'));
      })
      .finally(() => {
        if (cancelled) return;
        hasLoadedOnceRef.current = true;
        finish();
        setHasLoadedOnce(true);
      });

    return () => {
      cancelled = true;
    };
  }, [page, filterStatus, search, finish]);

  const handleFilterChange = (next: BusinessFilter) => {
    if (next === filterStatus) return;
    if (hasLoadedOnceRef.current) start(1);
    setFilterStatus(next);
    setPage(1);
  };

  const handlePageChange = (next: number) => {
    if (next === page || isPageLoading) return;
    start(next);
    setPage(next);
  };

  const activeOwnerCount = businesses.filter((b) => b.user?.isActive).length;
  const totalSales = businesses.reduce((sum, b) => sum + (b._count?.sales ?? 0), 0);
  const totalInvoices = businesses.reduce((sum, b) => sum + (b._count?.invoices ?? 0), 0);

  return (
    <div className='space-y-6'>
      {/* KPI Summary Cards */}
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <Panel className='p-4'>
          <div className='flex items-center justify-between text-ink-muted text-xs'>
            <span className='font-medium'>Total Businesses</span>
            <Building2 className='h-4 w-4 text-primary-600' />
          </div>
          <div className='mt-2 text-2xl font-bold tabular-nums text-ink'>
            {pagination?.total ?? (hasLoadedOnce ? businesses.length : '—')}
          </div>
          <div className='text-xs text-ink-subtle mt-1'>
            {pagination ? `Page ${pagination.page} of ${pagination.totalPages} · ${pagination.total} total` : 'Entities registered'}
          </div>
        </Panel>

        <Panel className='p-4'>
          <div className='flex items-center justify-between text-ink-muted text-xs'>
            <span className='font-medium'>Owner Active (this page)</span>
            <CheckCircle2 className='h-4 w-4 text-emerald-600' />
          </div>
          <div className='mt-2 text-2xl font-bold tabular-nums text-emerald-600'>
            {hasLoadedOnce ? activeOwnerCount : '—'}
          </div>
          <div className='text-xs text-ink-subtle mt-1'>
            {businesses.length > 0 ? `${activeOwnerCount}/${businesses.length} on this page` : 'No rows on this page'}
          </div>
        </Panel>

        <Panel className='p-4'>
          <div className='flex items-center justify-between text-ink-muted text-xs'>
            <span className='font-medium'>Sales (this page)</span>
            <TrendingUp className='h-4 w-4 text-emerald-600' />
          </div>
          <div className='mt-2 text-2xl font-bold tabular-nums text-ink'>
            {hasLoadedOnce ? formatCount(totalSales) : '—'}
          </div>
          <div className='text-xs text-ink-subtle mt-1'>Recorded across listed businesses</div>
        </Panel>

        <Panel className='p-4'>
          <div className='flex items-center justify-between text-ink-muted text-xs'>
            <span className='font-medium'>Invoices (this page)</span>
            <FileText className='h-4 w-4 text-amber-500' />
          </div>
          <div className='mt-2 text-2xl font-bold tabular-nums text-ink'>
            {hasLoadedOnce ? formatCount(totalInvoices) : '—'}
          </div>
          <div className='text-xs text-ink-subtle mt-1'>Issued across listed businesses</div>
        </Panel>
      </div>

      <PageHeader
        title='Business Entities'
        hint='All registered businesses filing taxes and holding dedicated virtual accounts.'
        actions={
          pagination && (
            <span className='text-[11px] text-ink-muted'>
              {pagination.total} registered {pagination.total === 1 ? 'entity' : 'entities'}
            </span>
          )
        }
      />

      {/* Filter Tabs & Search */}
      <div className='flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-center gap-2'>
          <button
            type='button'
            onClick={() => handleFilterChange('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              filterStatus === 'all'
                ? 'bg-primary-600 text-white'
                : 'text-ink-muted hover:bg-panel-subtle hover:text-ink border border-hairline'
            }`}
          >
            All{pagination && filterStatus === 'all' ? ` (${pagination.total})` : ''}
          </button>
          <button
            type='button'
            onClick={() => handleFilterChange('active')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              filterStatus === 'active'
                ? 'bg-emerald-600 text-white'
                : 'text-ink-muted hover:bg-panel-subtle hover:text-ink border border-hairline'
            }`}
          >
            Owner active{pagination && filterStatus === 'active' ? ` (${pagination.total})` : ''}
          </button>
          <button
            type='button'
            onClick={() => handleFilterChange('inactive')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              filterStatus === 'inactive'
                ? 'bg-rose-600 text-white'
                : 'text-ink-muted hover:bg-panel-subtle hover:text-ink border border-hairline'
            }`}
          >
            Owner inactive{pagination && filterStatus === 'inactive' ? ` (${pagination.total})` : ''}
          </button>
        </div>

        <div className='relative w-full sm:w-80'>
          <Search
            className='absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle'
            aria-hidden='true'
          />
          <input
            type='search'
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder='Search name, owner, email, TIN, merchant ID...'
            aria-label='Search businesses by name, owner, email, TIN, or merchant ID'
            className='h-8 w-full rounded border border-hairline-strong bg-panel pl-8 pr-8 text-xs text-ink placeholder:text-ink-subtle focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 focus:outline-none'
          />
          {searchInput && (
            <button
              type='button'
              onClick={() => setSearchInput('')}
              aria-label='Clear search'
              className='absolute right-2 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
            >
              <X className='h-3.5 w-3.5' />
            </button>
          )}
        </div>
      </div>

      {!hasLoadedOnce ? (
        <TableSkeleton rows={8} columns={8} />
      ) : businesses.length === 0 ? (
        <Panel>
          <PanelEmpty
            icon={Building2}
            title='No businesses found'
            hint={
              search
                ? 'No businesses match your search. Try clearing the search query or changing filters.'
                : 'No business entities registered on the platform.'
            }
          />
        </Panel>
      ) : (
        <Panel className='overflow-hidden'>
          <div
            className={`overflow-x-auto transition-opacity ${
              isPageLoading ? 'opacity-60 pointer-events-none' : 'opacity-100'
            }`}
            aria-busy={isPageLoading}
          >
            <table className='w-full min-w-[860px] text-left text-xs'>
              <thead className='border-b border-hairline-strong bg-panel-subtle text-[10px] font-semibold uppercase tracking-wider text-ink-muted'>
                <tr>
                  <th scope='col' className='px-3 py-1.5'>Business</th>
                  <th scope='col' className='px-3 py-1.5'>Owner</th>
                  <th scope='col' className='px-3 py-1.5'>Type</th>
                  <th scope='col' className='px-3 py-1.5'>Merchant ID</th>
                  <th scope='col' className='px-3 py-1.5'>Location</th>
                  <th scope='col' className='px-3 py-1.5'>Status</th>
                  <th scope='col' className='px-3 py-1.5'>Registered</th>
                  <th scope='col' className='px-3 py-1.5 text-right'>Actions</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-hairline'>
                {businesses.map((b) => (
                  <tr
                    key={b.id}
                    className='cursor-pointer transition-colors hover:bg-panel-subtle'
                    onClick={() => navigate(`/admin/businesses/${b.id}`)}
                  >
                    <td className='px-3 py-2'>
                      <Link
                        to={`/admin/businesses/${b.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className='font-semibold text-ink hover:text-primary-600 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
                      >
                        {b.businessName}
                      </Link>
                      {b.taxId && <p className='font-mono text-[10px] text-ink-subtle mt-0.5'>TIN {b.taxId}</p>}
                    </td>
                    <td className='px-3 py-2'>
                      <div className='text-ink font-medium'>{b.ownerName || '—'}</div>
                      {b.user?.email ? (
                        <Link
                          to={`/admin/users/${b.user.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className='text-[10px] text-ink-muted hover:text-primary-600 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
                        >
                          {b.user.email}
                        </Link>
                      ) : (
                        <div className='text-[10px] text-ink-subtle'>—</div>
                      )}
                    </td>
                    <td className='px-3 py-2 text-ink-muted'>{b.businessType || '—'}</td>
                    <td className='px-3 py-2 font-mono text-ink-muted whitespace-nowrap'>{b.merchantId || '—'}</td>
                    <td className='px-3 py-2 text-ink-muted'>
                      {[b.city, b.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className='px-3 py-2'>
                      <StatusPill tone={b.user?.isActive ? 'success' : 'danger'}>
                        {b.user?.isActive ? 'Owner active' : 'Owner inactive'}
                      </StatusPill>
                    </td>
                    <td className='px-3 py-2 whitespace-nowrap text-ink-muted'>{formatDate(b.createdAt)}</td>
                    <td className='px-3 py-2 text-right whitespace-nowrap'>
                      <Link
                        to={`/admin/businesses/${b.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className='inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink hover:bg-panel-subtle transition-colors'
                      >
                        Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination && (
            <PaginationBar
              pagination={pagination}
              onPageChange={handlePageChange}
              noun='businesses'
              isLoading={isPageLoading}
              pendingPage={pendingPage}
            />
          )}
        </Panel>
      )}
    </div>
  );
}
