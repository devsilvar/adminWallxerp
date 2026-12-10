import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, FileText, Package, Receipt, TrendingUp, Users, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';

import { Skeleton } from '@/components/ui/Skeleton.tsx';
import api from '@/lib/axios.ts';
import type { AdminBusinessDetail as AdminBusinessDetailType } from '@/types/index.ts';

import { formatCount } from './shared/format';
import { Panel, PanelEmpty } from './shared/Panel';
import StatusPill from './shared/StatusPill';
import { BusinessBankingCard } from './business-detail/BusinessBankingCard';
import { BusinessConfigAndOwnerCard } from './business-detail/BusinessConfigAndOwnerCard';
import { BusinessIdentityCard } from './business-detail/BusinessIdentityCard';
import { CopyValueButton } from './business-detail/DetailRow';

const COPY_FEEDBACK_MS = 2000;

function isNotFoundError(err: unknown): boolean {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    return (err as { response?: { status?: number } }).response?.status === 404;
  }
  return false;
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const response = (err as { response?: { data?: { error?: { message?: string } } } }).response;
    if (response?.data?.error?.message) return response.data.error.message;
  }
  return fallback;
}

/**
 * Full admin inspector view for a single registered business entity.
 */
export function AdminBusinessDetail() {
  const { businessId } = useParams<{ businessId: string }>();
  const navigate = useNavigate();
  const [business, setBusiness] = useState<AdminBusinessDetailType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeCopyKey, setActiveCopyKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!businessId) return;
    let cancelled = false;

    api
      .get(`/admin/businesses/${businessId}`)
      .then((r) => {
        if (cancelled) return;
        setBusiness(r.data.data as AdminBusinessDetailType);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isNotFoundError(err)) {
          toast.error(getApiErrorMessage(err, 'Business not found'));
          navigate('/admin/businesses', { replace: true });
          return;
        }
        toast.error(getApiErrorMessage(err, 'Failed to load business details'));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [businessId, navigate]);

  const handleCopy = (text: string, label: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setActiveCopyKey(key);
    toast.success(`${label} copied to clipboard`);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setActiveCopyKey(null), COPY_FEEDBACK_MS);
  };

  if (isLoading) {
    return (
      <div className='space-y-4'>
        <Skeleton width={280} height={28} rounded='lg' />
        <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6'>
          <Skeleton height={84} rounded='lg' />
          <Skeleton height={84} rounded='lg' />
          <Skeleton height={84} rounded='lg' />
          <Skeleton height={84} rounded='lg' />
          <Skeleton height={84} rounded='lg' />
          <Skeleton height={84} rounded='lg' />
        </div>
        <div className='grid grid-cols-1 gap-4 lg:grid-cols-3'>
          <div className='lg:col-span-2'>
            <Skeleton width='100%' height={420} rounded='lg' />
          </div>
          <Skeleton height={420} rounded='lg' />
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <Panel>
        <PanelEmpty
          icon={Building2}
          title='Business not found'
          hint='This business profile does not exist or could not be loaded.'
        />
        <div className='pb-8 text-center'>
          <Link
            to='/admin/businesses'
            className='inline-flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:underline'
          >
            <ArrowLeft className='h-3.5 w-3.5' />
            <span>Back to Business Entities</span>
          </Link>
        </div>
      </Panel>
    );
  }

  const activityCards = [
    { label: 'Sales', value: business._count?.sales ?? 0, icon: TrendingUp },
    { label: 'Expenses', value: business._count?.expenses ?? 0, icon: Receipt },
    { label: 'Invoices', value: business._count?.invoices ?? 0, icon: FileText },
    { label: 'Customers', value: business._count?.customers ?? 0, icon: Users },
    { label: 'Members', value: business._count?.members ?? 0, icon: UserCheck },
    { label: 'Marketplace', value: business._count?.marketplaceProducts ?? 0, icon: Package },
  ];

  return (
    <div className='space-y-6'>
      {/* Breadcrumb & Header */}
      <div className='space-y-3'>
        <div className='flex items-center gap-2'>
          <Link
            to='/admin/businesses'
            aria-label='Back to businesses directory'
            className='inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink transition-colors'
          >
            <ArrowLeft className='h-3.5 w-3.5' />
            <span>Business Entities</span>
          </Link>
          <span className='text-xs text-ink-subtle'>/</span>
          <span className='text-xs font-medium text-ink-muted truncate max-w-xs'>{business.businessName}</span>
        </div>

        <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex items-center gap-3'>
            {business.logoUrl ? (
              <img
                src={business.logoUrl}
                alt={`${business.businessName} logo`}
                className='h-12 w-12 shrink-0 rounded-xl border border-hairline object-cover bg-panel'
              />
            ) : (
              <div className='flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 border border-primary-100'>
                <Building2 className='h-5 w-5' />
              </div>
            )}
            <div>
              <h1 className='text-xl font-bold text-ink tracking-tight'>{business.businessName}</h1>
              <div className='flex items-center gap-1.5 text-xs text-ink-muted mt-0.5'>
                <span>Merchant ID:</span>
                <span className='font-mono text-ink'>{business.merchantId || '—'}</span>
                {business.merchantId && (
                  <CopyValueButton
                    value={business.merchantId}
                    label='Merchant ID'
                    copyKey='header-merchant-id'
                    activeCopyKey={activeCopyKey}
                    onCopy={handleCopy}
                  />
                )}
              </div>
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-1.5'>
            <StatusPill tone={business.user?.isActive ? 'success' : 'danger'}>
              {business.user?.isActive ? 'Owner active' : 'Owner inactive'}
            </StatusPill>
            <StatusPill tone={business.autoSplitEnabled ? 'info' : 'neutral'}>
              {business.autoSplitEnabled ? 'Auto-split On' : 'Auto-split Off'}
            </StatusPill>
            {business.taxProfile?.needsManualReview && (
              <StatusPill tone='warning'>Manual Review</StatusPill>
            )}
          </div>
        </div>
      </div>

      {/* Activity Counts */}
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6'>
        {activityCards.map((card) => {
          const Icon = card.icon;
          return (
            <Panel key={card.label} className='p-3'>
              <div className='flex items-center justify-between text-[11px] text-ink-muted'>
                <span>{card.label}</span>
                <Icon className='h-3.5 w-3.5 text-primary-600' />
              </div>
              <div className='mt-1.5 text-xl font-bold tabular-nums text-ink'>
                {formatCount(card.value)}
              </div>
            </Panel>
          );
        })}
      </div>

      {/* Detail Grid */}
      <div className='grid grid-cols-1 gap-6 lg:grid-cols-3 items-start'>
        <div className='lg:col-span-2 space-y-6'>
          <BusinessIdentityCard
            business={business}
            activeCopyKey={activeCopyKey}
            onCopy={handleCopy}
          />
          <BusinessBankingCard
            business={business}
            activeCopyKey={activeCopyKey}
            onCopy={handleCopy}
          />
        </div>
        <BusinessConfigAndOwnerCard
          business={business}
          activeCopyKey={activeCopyKey}
          onCopy={handleCopy}
        />
      </div>
    </div>
  );
}
