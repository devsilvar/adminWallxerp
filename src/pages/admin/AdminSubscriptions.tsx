import { getAccessToken } from '@/lib/session.ts';
import { useState, useEffect, useCallback, useRef } from 'react';
import {
  CreditCard,
  Search,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Clock,
  Eye,
  X,
  Phone,
  Building2,
  Mail,
  Loader2,
  FileText,
  Copy,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatNaira, formatCount } from './shared/format';
import api, { getErrorMessage } from '@/lib/axios.ts';
import { useAdminStatsStore } from '@/stores/admin.stats.store.ts';
import type {
  PlanMixBucket,
  RawSubscriptionDeskCounts,
  SubscriptionDeskCounts,
  SubscriptionSubmission,
} from '@/types/index.ts';
import { usePaginationTransition } from '@/hooks/usePaginationTransition';
import { getSSEClient } from '@/lib/sse-client';

type StatusTab = 'all' | 'pending' | 'approved' | 'rejected';

const bucket = (b?: Partial<PlanMixBucket> | null): PlanMixBucket => ({
  count: b?.count ?? 0,
  amountNaira: b?.amountNaira ?? 0,
});

const EMPTY_COUNTS: SubscriptionDeskCounts = {
  pending: 0,
  approved: 0,
  rejected: 0,
  totalRevenueApproved: 0,
  planMix: {
    monthly: bucket(),
    quarterly: bucket(),
    annual: bucket(),
    other: bucket(),
  },
  expiringSoon: {
    count: 0,
    windowDays: 7,
  },
};

function normalizeCounts(
  raw: RawSubscriptionDeskCounts | null | undefined,
): SubscriptionDeskCounts {
  return {
    pending: raw?.pending ?? 0,
    approved: raw?.approved ?? 0,
    rejected: raw?.rejected ?? 0,
    totalRevenueApproved: raw?.totalRevenueApproved ?? 0,
    planMix: {
      monthly: bucket(raw?.planMix?.monthly),
      quarterly: bucket(raw?.planMix?.quarterly),
      annual: bucket(raw?.planMix?.annual),
      other: bucket(raw?.planMix?.other),
    },
    expiringSoon: {
      count: raw?.expiringSoon?.count ?? 0,
      windowDays: raw?.expiringSoon?.windowDays ?? 7,
    },
  };
}

export default function AdminSubscriptions() {
  const [submissions, setSubmissions] = useState<SubscriptionSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const hasLoadedOnceRef = useRef(false);
  const [activeTab, setActiveTab] = useState<StatusTab>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const { isPageLoading, pendingPage, start, finish } = usePaginationTransition();
  const [counts, setCounts] = useState<SubscriptionDeskCounts>(EMPTY_COUNTS);

  // Selected submission for Receipt Inspector modal
  const [inspectingSub, setInspectingSub] = useState<SubscriptionSubmission | null>(null);

  // Approval / Rejection action state
  const [actionLoading, setActionLoading] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    if (hasLoadedOnceRef.current) start(page);
    try {
      const params: Record<string, any> = {
        page,
        limit: 20,
      };
      if (activeTab !== 'all') {
        params.status = activeTab;
      }
      if (search.trim()) {
        params.search = search.trim();
      }

      const res = await api.get('/admin/subscriptions', { params });
      if (res.data.success) {
        setSubmissions(res.data.data);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setCounts(normalizeCounts(res.data.counts));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load subscription submissions'));
    } finally {
      setLoading(false);
      finish();
      hasLoadedOnceRef.current = true;
    }
  }, [activeTab, page, search, start, finish]);

  const handlePageChange = (next: number) => {
    if (next === page || isPageLoading) return;
    start(next);
    setPage(next);
  };

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  // SSE Realtime Listeners for subscriptions
  useEffect(() => {
    const client = getSSEClient();

    const handleSubmitted = () => {
      fetchSubmissions();
      useAdminStatsStore.getState().fetchStats({ force: true });
    };

    const handleStatusChanged = (evt: { submissionId?: string; status?: string }) => {
      if (activeTab === 'pending' && evt?.submissionId && evt?.status !== 'pending') {
        setSubmissions((prev) => prev.filter((s) => s.id !== evt.submissionId));
      }
      fetchSubmissions();
      useAdminStatsStore.getState().fetchStats({ force: true });
    };

    client.on('subscription_submitted', handleSubmitted);
    client.on('subscription_status_changed', handleStatusChanged);

    return () => {
      client.off('subscription_submitted', handleSubmitted);
      client.off('subscription_status_changed', handleStatusChanged);
    };
  }, [fetchSubmissions, activeTab]);

  // Fallback 7s polling while actionable (pending submissions exist or counts.pending > 0)
  useEffect(() => {
    const hasPending = counts.pending > 0 || submissions.some((s) => s.status === 'pending');
    if (!hasPending) return;

    const interval = setInterval(() => {
      fetchSubmissions();
      useAdminStatsStore.getState().fetchStats();
    }, 7000);

    return () => clearInterval(interval);
  }, [counts.pending, submissions, fetchSubmissions]);

  const handleApprove = async (sub: SubscriptionSubmission) => {
    if (!window.confirm(`Are you sure you want to approve and activate the ${sub.plan} plan for ${sub.customerName}?`)) {
      return;
    }
    setActionLoading(true);
    try {
      await api.post(`/admin/subscriptions/${sub.id}/approve`, {});
      toast.success(`Subscription activated for ${sub.customerName}!`);
      setInspectingSub(null);
      useAdminStatsStore.getState().fetchStats({ force: true });
      fetchSubmissions();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to approve subscription'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!inspectingSub) return;
    if (!rejectionReason.trim() || rejectionReason.trim().length < 3) {
      toast.error('Please enter a clear reason for rejecting this payment proof');
      return;
    }

    setActionLoading(true);
    try {
      await api.post(`/admin/subscriptions/${inspectingSub.id}/reject`, {
        reason: rejectionReason.trim(),
      });
      toast.success('Subscription rejected and user notified.');
      setRejectModalOpen(false);
      setRejectionReason('');
      setInspectingSub(null);
      useAdminStatsStore.getState().fetchStats({ force: true });
      fetchSubmissions();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to reject subscription'));
    } finally {
      setActionLoading(false);
    }
  };

  const getReceiptUrl = (sub: SubscriptionSubmission | null): string => {
    if (!sub || (!sub.receiptUrl && !sub.receiptPath)) return '';
    // If it's already a full public URL (e.g. Cloudinary HTTPS link), use it directly
    if (sub.receiptUrl && (sub.receiptUrl.startsWith('http://') || sub.receiptUrl.startsWith('https://'))) {
      return sub.receiptUrl;
    }

    const token = getAccessToken() || '';
    const base = (api.defaults.baseURL || '/api/v1').replace(/\/+$/, '');

    let url = sub.receiptUrl || `/admin/subscriptions/${sub.id}/receipt`;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      if (url.startsWith('/api/v1')) {
        url = base.startsWith('http') ? `${base.replace(/\/api\/v1$/, '')}${url}` : url;
      } else {
        url = `${base}${url.startsWith('/') ? '' : '/'}${url}`;
      }
    }

    if (token) {
      const sep = url.includes('?') ? '&' : '?';
      url = `${url}${sep}token=${encodeURIComponent(token)}`;
    }
    return url;
  };

  const isPdf =
    inspectingSub?.receiptMime?.toLowerCase().includes('pdf') ||
    inspectingSub?.receiptFileName?.toLowerCase().endsWith('.pdf') ||
    inspectingSub?.receiptUrl?.toLowerCase().includes('.pdf');

  const resolvedReceiptUrl = getReceiptUrl(inspectingSub);

  return (
    <div className='space-y-6'>
      {/* Header */}
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <div className='flex items-center gap-2'>
            <h1 className='text-xl sm:text-2xl font-bold tracking-tight text-ink'>
              Subscriptions Desk
            </h1>
            <span className='rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-semibold text-primary-800'>
              Zenith Bank Direct
            </span>
          </div>
          <p className='text-xs sm:text-sm text-ink-muted mt-1'>
            Review user payment proof receipts, verify transfers to Zenith Bank Plc (1214382269), and 1-click activate plans.
          </p>
        </div>

        <button
          onClick={() => {
            fetchSubmissions();
            useAdminStatsStore.getState().fetchStats({ force: true });
          }}
          disabled={loading}
          className='inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-hairline bg-panel px-3.5 py-2 text-xs font-semibold text-ink shadow-2xs hover:bg-panel-subtle transition-colors'
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className='grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4'>
        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Pending Verification</span>
            <Clock className='h-4 w-4 text-amber-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-amber-600 tabular-nums'>
            {counts.pending}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>Awaiting admin verification</p>
        </div>

        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Approved & Active</span>
            <CheckCircle2 className='h-4 w-4 text-emerald-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-emerald-600 tabular-nums'>
            {counts.approved}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>Paid subscriptions active</p>
        </div>

        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Rejected Submissions</span>
            <XCircle className='h-4 w-4 text-rose-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-rose-600 tabular-nums'>
            {counts.rejected}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>Invalid/unconfirmed proofs</p>
        </div>

        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Total Collected</span>
            <CreditCard className='h-4 w-4 text-primary-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-primary-700 tabular-nums'>
            {formatNaira(counts.totalRevenueApproved)}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>Cumulative subscription volume</p>
        </div>
      </div>

      {/* Plan mix & renewals */}
      <div className='grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4'>
        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Expiring Soon</span>
            <CalendarClock className='h-4 w-4 text-amber-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-amber-600 tabular-nums'>
            {formatCount(counts.expiringSoon.count)}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>
            Paid plans ending in {counts.expiringSoon.windowDays} days
          </p>
        </div>

        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Monthly Plans</span>
            <CalendarDays className='h-4 w-4 text-primary-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-primary-700 tabular-nums'>
            {formatCount(counts.planMix.monthly.count)}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>
            {formatNaira(counts.planMix.monthly.amountNaira)} collected · approved payments
          </p>
        </div>

        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Quarterly Plans</span>
            <CalendarRange className='h-4 w-4 text-emerald-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-emerald-600 tabular-nums'>
            {formatCount(counts.planMix.quarterly.count)}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>
            {formatNaira(counts.planMix.quarterly.amountNaira)} collected · approved payments
          </p>
        </div>

        <div className='rounded-xl border border-hairline bg-panel p-4 shadow-2xs'>
          <div className='flex items-center justify-between text-ink-subtle'>
            <span className='text-xs font-medium'>Yearly Plans</span>
            <CalendarCheck className='h-4 w-4 text-violet-500' />
          </div>
          <p className='mt-2 text-2xl font-bold text-violet-600 tabular-nums'>
            {formatCount(counts.planMix.annual.count)}
          </p>
          <p className='text-[11px] text-ink-subtle mt-0.5'>
            {formatNaira(counts.planMix.annual.amountNaira)} collected · approved payments
          </p>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-hairline pb-4'>
        <div className='flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0'>
          {(
            [
              { id: 'all', label: 'All Submissions' },
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'approved', label: `Approved (${counts.approved})` },
              { id: 'rejected', label: `Rejected (${counts.rejected})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-primary-600 text-white shadow-2xs'
                  : 'text-ink-muted hover:bg-panel-subtle hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className='relative w-full sm:w-72'>
          <Search className='absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle' />
          <input
            type='text'
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder='Search customer, email, business, ref…'
            className='w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-hairline bg-panel text-ink placeholder:text-ink-subtle focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500'
          />
        </div>
      </div>

      {/* Submissions Table */}
      <div className='overflow-hidden rounded-xl border border-hairline bg-panel shadow-2xs'>
        <div className={`overflow-x-auto transition-opacity ${isPageLoading ? 'opacity-60 pointer-events-none' : 'opacity-100'}`} aria-busy={isPageLoading}>
          <table className='w-full text-left text-xs'>
            <thead className='border-b border-hairline bg-panel-subtle text-ink-muted uppercase tracking-wider font-semibold text-[10px]'>
              <tr>
                <th className='py-3 px-4'>Customer / Business</th>
                <th className='py-3 px-4'>Plan & Cycle</th>
                <th className='py-3 px-4'>Amount Paid</th>
                <th className='py-3 px-4'>Status</th>
                <th className='py-3 px-4'>Submitted At</th>
                <th className='py-3 px-4 text-right'>Action</th>
              </tr>
            </thead>
            <tbody className='divide-y divide-hairline'>
              {loading ? (
                <tr>
                  <td colSpan={6} className='py-12 text-center text-ink-subtle'>
                    <RefreshCw className='mx-auto h-6 w-6 animate-spin mb-2 text-primary-600' />
                    Loading submissions queue…
                  </td>
                </tr>
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className='py-12 text-center text-ink-subtle'>
                    <AlertCircle className='mx-auto h-8 w-8 mb-2 text-ink-subtle opacity-40' />
                    <p className='font-semibold text-ink'>No subscription submissions found</p>
                    <p className='text-[11px] mt-0.5'>
                      {search ? 'Try clearing your search query.' : 'New transfers will appear here.'}
                    </p>
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => {
                  const statusColors: Record<string, string> = {
                    pending: 'bg-amber-50 text-amber-800 border-amber-200',
                    approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                    rejected: 'bg-rose-50 text-rose-800 border-rose-200',
                  };

                  return (
                    <tr
                      key={sub.id}
                      className='hover:bg-panel-subtle/50 transition-colors cursor-pointer'
                      onClick={() => setInspectingSub(sub)}
                    >
                      <td className='py-3.5 px-4'>
                        <div className='flex items-center gap-2.5'>
                          <div className='h-8 w-8 rounded-full bg-primary-100 text-primary-700 font-bold flex items-center justify-center shrink-0'>
                            {sub.customerName.charAt(0).toUpperCase()}
                          </div>
                          <div className='min-w-0'>
                            <p className='font-bold text-ink truncate'>{sub.customerName}</p>
                            <p className='text-[11px] text-ink-muted truncate'>{sub.email}</p>
                            {sub.businessName && (
                              <p className='text-[10px] text-ink-subtle truncate flex items-center gap-1 mt-0.5'>
                                <Building2 className='h-3 w-3 shrink-0' />
                                <span>{sub.businessName}</span>
                              </p>
                            )}
                            {sub.paymentChannel === 'online_gateway' && (
                              <div className='flex flex-wrap items-center gap-1 mt-1'>
                                <span className='inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200'>
                                  Online{sub.gatewayProvider ? ` · ${sub.gatewayProvider}` : ''}
                                </span>
                                {sub.gatewayReference && (
                                  <span className='text-[10px] font-mono text-ink-muted truncate max-w-[160px]' title={sub.gatewayReference}>
                                    {sub.gatewayReference}
                                  </span>
                                )}
                              </div>
                            )}
                            {(sub.receiptFileName || sub.receiptUrl) && (
                              <div className='flex items-center gap-1 mt-1'>
                                <span className='inline-flex items-center gap-1 text-[10px] text-primary-700 bg-primary-50 px-1.5 py-0.2 rounded border border-primary-200/60 max-w-[190px] truncate'>
                                  <FileText className='h-2.5 w-2.5 shrink-0' />
                                  <span className='truncate'>{sub.receiptFileName || 'Proof Document'}</span>
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className='py-3.5 px-4'>
                        <div className='font-semibold text-ink'>{sub.plan}</div>
                        <span className='inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-canvas text-ink-subtle border border-hairline mt-0.5'>
                          {sub.billingCycle}
                        </span>
                      </td>

                      <td className='py-3.5 px-4'>
                        <span className='font-bold text-ink tabular-nums text-sm'>
                          {formatNaira(Number(sub.amount))}
                        </span>
                      </td>

                      <td className='py-3.5 px-4'>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                            statusColors[sub.status] || 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {sub.status === 'pending' && <Clock className='h-3 w-3' />}
                          {sub.status === 'approved' && <CheckCircle2 className='h-3 w-3' />}
                          {sub.status === 'rejected' && <XCircle className='h-3 w-3' />}
                          <span>{sub.status}</span>
                        </span>
                      </td>

                      <td className='py-3.5 px-4 text-ink-muted whitespace-nowrap text-[11px]'>
                        {new Date(sub.createdAt).toLocaleDateString('en-NG', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>

                      <td className='py-3.5 px-4 text-right'>
                        <div className='inline-flex items-center justify-end gap-1.5'>
                          {(() => {
                            const rowReceiptUrl = getReceiptUrl(sub);
                            const isOnline = sub.paymentChannel === 'online_gateway';
                            return (
                              <>
                                <button
                                  type='button'
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInspectingSub(sub);
                                  }}
                                  className='inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-50 transition-colors shadow-2xs'
                                >
                                  <Eye className='h-3.5 w-3.5' />
                                  <span>{isOnline || !rowReceiptUrl ? 'Inspect' : 'View Proof'}</span>
                                </button>
                                {!isOnline && rowReceiptUrl && (
                                  <a
                                    href={rowReceiptUrl}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    onClick={(e) => e.stopPropagation()}
                                    title='Open receipt directly in new tab'
                                    className='p-1.5 rounded-lg border border-hairline bg-panel text-ink-muted hover:text-primary-700 hover:bg-primary-50 transition-colors shadow-2xs'
                                  >
                                    <ExternalLink className='h-3.5 w-3.5' />
                                  </a>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className='flex items-center justify-between border-t border-hairline px-4 py-3 bg-panel-subtle text-xs'>
            <span className='text-ink-subtle'>
              Page {page} of {totalPages}
            </span>
            <div className='flex items-center gap-2'>
              <button
                disabled={page <= 1 || isPageLoading}
                aria-busy={isPageLoading && pendingPage === page - 1}
                onClick={() => handlePageChange(Math.max(1, page - 1))}
                className='inline-flex items-center gap-1.5 rounded border border-hairline bg-panel px-2.5 py-1 text-xs font-semibold disabled:opacity-40'
              >
                {isPageLoading && pendingPage === page - 1 ? <Loader2 className='h-3.5 w-3.5 animate-spin text-primary-600' /> : null}
                Previous
              </button>
              <button
                disabled={page >= totalPages || isPageLoading}
                aria-busy={isPageLoading && pendingPage === page + 1}
                onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
                className='inline-flex items-center gap-1.5 rounded border border-hairline bg-panel px-2.5 py-1 text-xs font-semibold disabled:opacity-40'
              >
                Next
                {isPageLoading && pendingPage === page + 1 ? <Loader2 className='h-3.5 w-3.5 animate-spin text-primary-600' /> : null}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Receipt Inspector Modal ── */}
      {inspectingSub && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150'>
          <div className='relative w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-panel border border-hairline shadow-2xl flex flex-col md:flex-row'>
            {/* Left: Document View (Image, PDF, or Online Gateway Summary) */}
            <div className='md:w-3/5 bg-gray-900 flex flex-col items-center justify-center p-4 min-h-[320px] md:min-h-[500px] border-b md:border-b-0 md:border-r border-hairline overflow-auto'>
              {!resolvedReceiptUrl ? (
                inspectingSub.paymentChannel === 'online_gateway' ? (
                  <div className='text-center p-8 text-gray-200 max-w-sm space-y-3'>
                    <div className='mx-auto h-12 w-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center'>
                      <CreditCard className='h-6 w-6' />
                    </div>
                    <p className='text-sm font-bold text-white'>
                      Online Gateway Checkout
                    </p>
                    <p className='text-xs text-gray-400'>
                      Verified server-to-server via{' '}
                      <span className='font-semibold text-emerald-300 capitalize'>
                        {inspectingSub.gatewayProvider || 'online gateway'}
                      </span>
                      . No manual bank transfer receipt is required.
                    </p>
                    {inspectingSub.gatewayReference && (
                      <div className='rounded-lg bg-gray-800/80 border border-gray-700 px-3 py-2 text-[11px] font-mono text-gray-200 break-all'>
                        {inspectingSub.gatewayReference}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className='text-center p-8 text-gray-400'>
                    <FileText className='mx-auto h-12 w-12 opacity-30 mb-2' />
                    <p className='text-sm font-medium'>No receipt document uploaded</p>
                  </div>
                )
              ) : isPdf ? (
                <div className='w-full h-full min-h-[420px] flex flex-col'>
                  <iframe
                    src={resolvedReceiptUrl}
                    title='Receipt PDF Preview'
                    className='w-full flex-1 min-h-[420px] rounded-lg bg-white border-0 shadow-md'
                  />
                </div>
              ) : (
                <div className='relative max-w-full max-h-full flex items-center justify-center'>
                  <img
                    src={resolvedReceiptUrl}
                    alt='Payment proof receipt'
                    className='max-w-full max-h-[480px] object-contain rounded-lg shadow-md'
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.style.display = 'none';
                      const parent = target.parentElement;
                      if (parent && !parent.querySelector('.img-fallback')) {
                        const fallback = document.createElement('div');
                        fallback.className = 'img-fallback text-center p-6 text-gray-300';
                        fallback.innerHTML = `
                          <p class="text-xs text-gray-400 mb-2">Image preview could not be rendered directly in window.</p>
                          <a href="${resolvedReceiptUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700">
                            Open Uploaded Document
                          </a>
                        `;
                        parent.appendChild(fallback);
                      }
                    }}
                  />
                </div>
              )}

              {resolvedReceiptUrl && (
                <div className='mt-3 flex flex-wrap items-center justify-center gap-2'>
                  <a
                    href={resolvedReceiptUrl}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors shadow-xs'
                  >
                    <ExternalLink className='h-3.5 w-3.5' />
                    <span>Open Full Size / Download</span>
                  </a>
                  {inspectingSub?.receiptUrl && (
                    <button
                      type='button'
                      onClick={() => {
                        navigator.clipboard.writeText(inspectingSub.receiptUrl!);
                        toast.success('Receipt link copied to clipboard!');
                      }}
                      className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors shadow-xs'
                    >
                      <Copy className='h-3.5 w-3.5' />
                      <span>Copy Direct Link</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Right: Customer & Action Panel */}
            <div className='md:w-2/5 p-6 flex flex-col justify-between overflow-y-auto max-h-[85vh]'>
              <div className='space-y-5'>
                <div className='flex items-start justify-between'>
                  <div>
                    <span className='rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-primary-100 text-primary-800'>
                      Submission Details
                    </span>
                    <h3 className='text-lg font-bold text-ink mt-1'>
                      {inspectingSub.customerName}
                    </h3>
                  </div>
                  <button
                    onClick={() => setInspectingSub(null)}
                    className='rounded-full p-1.5 text-ink-subtle hover:bg-panel-subtle hover:text-ink'
                  >
                    <X className='h-4 w-4' />
                  </button>
                </div>

                {/* Details list */}
                <div className='rounded-xl border border-hairline bg-panel-subtle/50 p-3.5 space-y-2 text-xs'>
                  <div className='flex items-center justify-between'>
                    <span className='text-ink-muted flex items-center gap-1'>
                      <Mail className='h-3 w-3' /> Email:
                    </span>
                    <a
                      href={`mailto:${inspectingSub.email}`}
                      className='font-semibold text-primary-700 hover:underline'
                    >
                      {inspectingSub.email}
                    </a>
                  </div>

                  {inspectingSub.phone && (
                    <div className='flex items-center justify-between'>
                      <span className='text-ink-muted flex items-center gap-1'>
                        <Phone className='h-3 w-3' /> Phone:
                      </span>
                      <a
                        href={`https://wa.me/${inspectingSub.phone.replace(/[^0-9]/g, '')}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='font-semibold text-emerald-700 hover:underline'
                      >
                        {inspectingSub.phone}
                      </a>
                    </div>
                  )}

                  {inspectingSub.businessName && (
                    <div className='flex items-center justify-between'>
                      <span className='text-ink-muted flex items-center gap-1'>
                        <Building2 className='h-3 w-3' /> Business:
                      </span>
                      <span className='font-semibold text-ink'>
                        {inspectingSub.businessName}
                      </span>
                    </div>
                  )}

                  <div className='flex items-center justify-between border-t border-hairline pt-2'>
                    <span className='text-ink-muted'>Plan Requested:</span>
                    <span className='font-bold text-ink'>
                      {inspectingSub.plan} ({inspectingSub.billingCycle})
                    </span>
                  </div>

                  <div className='flex items-center justify-between'>
                    <span className='text-ink-muted'>
                      {inspectingSub.paymentChannel === 'online_gateway' ? 'Plan Amount (Net):' : 'Claimed Amount:'}
                    </span>
                    <span className='font-extrabold text-primary-700 text-sm'>
                      {formatNaira(Number(inspectingSub.amount))}
                    </span>
                  </div>

                  {inspectingSub.paymentChannel === 'online_gateway' && (
                    <>
                      <div className='flex items-center justify-between'>
                        <span className='text-ink-muted'>Payment Channel:</span>
                        <span className='inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700'>
                          Online · {inspectingSub.gatewayProvider || 'end2endpay'}
                        </span>
                      </div>
                      {inspectingSub.gatewayReference && (
                        <div className='flex items-center justify-between gap-2'>
                          <span className='text-ink-muted shrink-0'>Gateway Ref:</span>
                          <span className='font-mono text-[11px] text-ink truncate' title={inspectingSub.gatewayReference}>
                            {inspectingSub.gatewayReference}
                          </span>
                        </div>
                      )}
                      {inspectingSub.processingFee != null && (
                        <div className='flex items-center justify-between'>
                          <span className='text-ink-muted'>Processing Fee:</span>
                          <span className='font-semibold text-ink tabular-nums'>
                            {formatNaira(Number(inspectingSub.processingFee))}
                          </span>
                        </div>
                      )}
                      {inspectingSub.grossAmount != null && (
                        <div className='flex items-center justify-between'>
                          <span className='text-ink-muted'>Gross Paid:</span>
                          <span className='font-semibold text-ink tabular-nums'>
                            {formatNaira(Number(inspectingSub.grossAmount))}
                          </span>
                        </div>
                      )}
                    </>
                  )}

                  {(inspectingSub.paymentChannel !== 'online_gateway' || resolvedReceiptUrl) && (
                    <div className='flex items-center justify-between border-t border-hairline pt-2'>
                      <span className='text-ink-muted flex items-center gap-1'>
                        <FileText className='h-3 w-3' /> Proof Document:
                      </span>
                      {resolvedReceiptUrl ? (
                        <a
                          href={resolvedReceiptUrl}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='font-semibold text-primary-700 hover:underline flex items-center gap-1 max-w-[200px] truncate'
                          title={inspectingSub.receiptFileName || inspectingSub.receiptUrl || 'View receipt'}
                        >
                          <span className='truncate'>{inspectingSub.receiptFileName || 'View Receipt File'}</span>
                          <ExternalLink className='h-3 w-3 shrink-0' />
                        </a>
                      ) : (
                        <span className='text-ink-subtle italic'>Not provided</span>
                      )}
                    </div>
                  )}

                  {inspectingSub.notes && (
                    <div className='border-t border-hairline pt-2'>
                      <span className='text-ink-muted block text-[11px] mb-0.5'>Notes / Session Ref:</span>
                      <p className='text-ink italic bg-panel p-2 rounded border border-hairline'>
                        "{inspectingSub.notes}"
                      </p>
                    </div>
                  )}

                  {inspectingSub.rejectionReason && (
                    <div className='border-t border-hairline pt-2'>
                      <span className='text-rose-600 block text-[11px] font-semibold mb-0.5'>Rejection Reason:</span>
                      <p className='text-rose-700 bg-rose-50 p-2 rounded border border-rose-200'>
                        {inspectingSub.rejectionReason}
                      </p>
                    </div>
                  )}
                </div>

                {/* Receiving Bank verification alert — manual bank transfers only */}
                {inspectingSub.paymentChannel !== 'online_gateway' && (
                  <div className='rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800'>
                    <p className='font-bold flex items-center gap-1'>
                      <CheckCircle2 className='h-3.5 w-3.5 text-emerald-600' />
                      Zenith Bank Plc Verification
                    </p>
                    <p className='text-[11px] text-emerald-700 mt-0.5'>
                      Please confirm credit in Zenith Bank: <strong>1214382269</strong> (WallX Africa Limited) before approving.
                    </p>
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className='pt-5 border-t border-hairline mt-4 space-y-2'>
                {inspectingSub.status === 'pending' ? (
                  <>
                    <button
                      type='button'
                      disabled={actionLoading}
                      onClick={() => handleApprove(inspectingSub)}
                      className='w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50'
                    >
                      <CheckCircle2 className='h-4 w-4' />
                      <span>{actionLoading ? 'Activating…' : 'Approve & Activate Plan'}</span>
                    </button>

                    <button
                      type='button'
                      disabled={actionLoading}
                      onClick={() => setRejectModalOpen(true)}
                      className='w-full py-2 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs transition-colors disabled:opacity-50'
                    >
                      Reject Submission
                    </button>
                  </>
                ) : (
                  <div className='text-center py-2'>
                    <span className='text-xs font-semibold text-ink-muted capitalize'>
                      This submission has been {inspectingSub.status}.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Rejection Reason Modal ── */}
      {rejectModalOpen && inspectingSub && (
        <div className='fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150'>
          <div className='w-full max-w-md rounded-2xl bg-panel border border-hairline p-6 shadow-2xl space-y-4'>
            <div className='flex items-start justify-between'>
              <div>
                <h3 className='text-base font-bold text-ink'>Reject Payment Proof</h3>
                <p className='text-xs text-ink-muted mt-0.5'>
                  Provide an explanation. This reason will be emailed directly to {inspectingSub.customerName}.
                </p>
              </div>
              <button
                onClick={() => setRejectModalOpen(false)}
                className='rounded-full p-1 text-ink-subtle hover:bg-panel-subtle'
              >
                <X className='h-4 w-4' />
              </button>
            </div>

            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder='e.g. Transfer receipt did not match our Zenith Bank statement credit, or the transaction reference was illegible.'
              className='w-full p-3 text-xs rounded-xl border border-hairline bg-panel text-ink focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500'
            />

            <div className='flex items-center justify-end gap-2 pt-2'>
              <button
                type='button'
                onClick={() => setRejectModalOpen(false)}
                className='px-3.5 py-1.5 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-panel-subtle'
              >
                Cancel
              </button>
              <button
                type='button'
                disabled={actionLoading || !rejectionReason.trim()}
                onClick={handleRejectSubmit}
                className='px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50'
              >
                {actionLoading ? 'Rejecting…' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
