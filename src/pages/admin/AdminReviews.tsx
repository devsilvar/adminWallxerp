import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Flag, MessageSquare, Search, Star, X } from 'lucide-react';
import { TableSkeleton } from '@/components/ui/Skeleton.tsx';
import api from '@/lib/axios.ts';
import toast from 'react-hot-toast';
import PageHeader from './shared/PageHeader';
import PaginationBar from './shared/Pagination';
import { Panel, PanelEmpty } from './shared/Panel';
import SegmentedControl from './shared/SegmentedControl';
import StatusPill from './shared/StatusPill';
import { formatStamp } from './shared/format';
import type {
  AdminMarketplaceReview,
  AdminMarketplaceReviewAnalytics,
  Pagination,
} from '@/types/index.ts';
import { usePaginationTransition } from '@/hooks/usePaginationTransition';

type ReviewSource = 'feedback' | 'marketplace';
type SentimentFilter = 'all' | 'positive' | 'neutral' | 'negative';
type MarketplaceModerationFilter = 'all' | 'flagged' | 'visible' | 'hidden';
type RatingFilter = 'all' | '1' | '2' | '3' | '4' | '5';

interface ReviewRow {
  id: string;
  rating: number;
  sentiment: 'positive' | 'neutral' | 'negative';
  tags: string[];
  comment: string | null;
  userName: string | null;
  userEmail: string | null;
  createdAt: string;
  user?: { id: string; email: string; fullName: string | null; subscriptionTier: string | null } | null;
  business?: { id: string; businessName: string } | null;
}

interface Analytics {
  totalCount: number;
  averageRating: number;
  ratingDistribution: Record<string, number>;
  topTags: Array<{ tag: string; count: number }>;
}

const SOURCE_OPTIONS: ReadonlyArray<{ value: ReviewSource; label: string }> = [
  { value: 'feedback', label: 'UserFeedback' },
  { value: 'marketplace', label: 'Marketplace' },
];

const SENTIMENT_OPTIONS: ReadonlyArray<{ value: SentimentFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'positive', label: 'Positive' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'negative', label: 'Negative' },
];

const MARKETPLACE_FILTER_OPTIONS: ReadonlyArray<{
  value: MarketplaceModerationFilter;
  label: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'visible', label: 'Visible' },
  { value: 'hidden', label: 'Hidden' },
];

const RATING_OPTIONS: ReadonlyArray<{ value: RatingFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: '5', label: '5★' },
  { value: '4', label: '4★' },
  { value: '3', label: '3★' },
  { value: '2', label: '2★' },
  { value: '1', label: '1★' },
];

function sentimentTone(s: string) {
  if (s === 'positive') return 'success' as const;
  if (s === 'negative') return 'danger' as const;
  return 'neutral' as const;
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${i < rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export default function AdminReviews() {
  const [source, setSource] = useState<ReviewSource>('feedback');
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [marketplaceReviews, setMarketplaceReviews] = useState<AdminMarketplaceReview[]>([]);
  const [marketplaceAnalytics, setMarketplaceAnalytics] =
    useState<AdminMarketplaceReviewAnalytics | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sentiment, setSentiment] = useState<SentimentFilter>('all');
  const [marketplaceFilter, setMarketplaceFilter] = useState<MarketplaceModerationFilter>('all');
  const [rating, setRating] = useState<RatingFilter>('all');
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [mutatingReviewId, setMutatingReviewId] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const { isPageLoading, pendingPage, start, finish } = usePaginationTransition();

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    if (hasLoadedOnce) start(page);

    if (source === 'feedback') {
      const params: Record<string, unknown> = { page, limit: 20 };
      if (search) params.search = search;
      if (sentiment !== 'all') params.sentiment = sentiment;
      if (rating !== 'all') params.rating = Number(rating);

      api
        .get('/admin/reviews', { params })
        .then((r) => {
          if (cancelled) return;
          setReviews(r.data.data ?? []);
          setPagination(r.data.pagination ?? null);
          if (r.data.analytics) setAnalytics(r.data.analytics);
        })
        .catch((err: any) => {
          if (cancelled) return;
          toast.error(err?.response?.data?.error?.message || 'Failed to load reviews');
        })
        .finally(() => {
          if (cancelled) return;
          finish();
          setHasLoadedOnce(true);
        });
    } else {
      const params: Record<string, unknown> = { page, limit: 20 };
      if (search) params.search = search;
      if (rating !== 'all') params.rating = Number(rating);
      if (marketplaceFilter === 'flagged') params.flagged = true;
      if (marketplaceFilter === 'hidden') params.hidden = true;
      if (marketplaceFilter === 'visible') params.hidden = false;

      api
        .get('/admin/marketplace/reviews', { params })
        .then((r) => {
          if (cancelled) return;
          setMarketplaceReviews(r.data.data ?? []);
          setPagination(r.data.pagination ?? null);
          if (r.data.analytics) setMarketplaceAnalytics(r.data.analytics);
        })
        .catch((err: any) => {
          if (cancelled) return;
          toast.error(err?.response?.data?.error?.message || 'Failed to load marketplace reviews');
        })
        .finally(() => {
          if (cancelled) return;
          finish();
          setHasLoadedOnce(true);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [source, page, search, sentiment, marketplaceFilter, rating, reloadNonce]);

  const handleSourceChange = (nextSource: ReviewSource) => {
    if (nextSource === source) return;
    setSource(nextSource);
    setPage(1);
    setHasLoadedOnce(false);
    setPagination(null);
  };

  const handlePageChange = (next: number) => {
    if (next === page || isPageLoading) return;
    start(next);
    setPage(next);
  };

  const handleToggleHide = async (row: AdminMarketplaceReview) => {
    if (mutatingReviewId) return;
    const isHidden = Boolean(row.hiddenAt);
    const endpoint = `/admin/marketplace/reviews/${encodeURIComponent(row.id)}/${
      isHidden ? 'unhide' : 'hide'
    }`;

    setMutatingReviewId(row.id);
    try {
      const res = await api.post(endpoint);
      const updated = res.data.data as AdminMarketplaceReview;
      setMarketplaceReviews((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, hiddenAt: updated?.hiddenAt ?? (isHidden ? null : new Date().toISOString()) } : item
        )
      );
      toast.success(isHidden ? 'Review restored to marketplace' : 'Review hidden from marketplace');
      setReloadNonce((n) => n + 1);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.error?.message ||
          `Failed to ${isHidden ? 'unhide' : 'hide'} review`
      );
    } finally {
      setMutatingReviewId(null);
    }
  };

  const distribution = useMemo(() => {
    if (!analytics) return null;
    const max = Math.max(...Object.values(analytics.ratingDistribution), 1);
    return {
      max,
      entries: [5, 4, 3, 2, 1].map((n) => ({
        n,
        count:
          analytics.ratingDistribution[String(n)] ??
          analytics.ratingDistribution[n as unknown as string] ??
          0,
      })),
    };
  }, [analytics]);

  const activeRowsCount =
    source === 'feedback' ? reviews.length : marketplaceReviews.length;

  return (
    <div className="space-y-4">
      <PageHeader
        title={source === 'feedback' ? 'User Reviews & Feedback' : 'Marketplace Product Reviews'}
        hint={
          source === 'feedback'
            ? 'Ratings, sentiment and tags submitted via the in-app review prompt.'
            : 'Moderate product-level shopper reviews, flagged abuse reports, and visibility.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              label="Source"
              value={source}
              onChange={(v) => handleSourceChange(v as ReviewSource)}
              options={SOURCE_OPTIONS}
            />
            {pagination && (
              <span className="text-[11px] text-ink-muted">
                {pagination.total} {pagination.total === 1 ? 'review' : 'reviews'} total
                {source === 'feedback' && analytics
                  ? ` · avg ${analytics.averageRating.toFixed(2)}★`
                  : source === 'marketplace' && marketplaceAnalytics?.averageRating != null
                  ? ` · avg ${marketplaceAnalytics.averageRating.toFixed(2)}★`
                  : ''}
              </span>
            )}
          </div>
        }
      />

      {source === 'feedback' && analytics && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Panel className="px-3 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">Average rating</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums text-ink">{analytics.averageRating.toFixed(2)}</span>
              <Stars rating={Math.round(analytics.averageRating)} />
              <span className="text-xs text-ink-muted">/ 5 · {analytics.totalCount} reviews</span>
            </div>
          </Panel>
          <Panel className="px-3 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">Rating distribution</p>
            <div className="mt-2 space-y-1">
              {distribution?.entries.map(({ n, count }) => (
                <div key={n} className="flex items-center gap-2 text-xs">
                  <span className="w-6 tabular-nums text-ink-muted">{n}★</span>
                  <div className="h-1.5 flex-1 rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all"
                      style={{ width: `${(count / (distribution?.max || 1)) * 100}%` }}
                    />
                  </div>
                  <span className="w-6 text-right tabular-nums text-ink-muted">{count}</span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel className="px-3 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">Top tags</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {analytics.topTags.length === 0 ? (
                <span className="text-xs text-ink-muted">No tags yet</span>
              ) : (
                analytics.topTags.slice(0, 8).map(({ tag, count }) => (
                  <span key={tag} className="rounded-full border border-hairline bg-panel-subtle px-2 py-0.5 text-xs text-ink">
                    {tag} <span className="text-ink-muted">×{count}</span>
                  </span>
                ))
              )}
            </div>
          </Panel>
        </div>
      )}

      {source === 'marketplace' && marketplaceAnalytics && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Panel className="px-3 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
              Visible Average Rating
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums text-ink">
                {marketplaceAnalytics.averageRating != null
                  ? marketplaceAnalytics.averageRating.toFixed(2)
                  : '—'}
              </span>
              {marketplaceAnalytics.averageRating != null && (
                <Stars rating={Math.round(marketplaceAnalytics.averageRating)} />
              )}
              <span className="text-xs text-ink-muted">
                · {marketplaceAnalytics.visibleCount} visible
              </span>
            </div>
          </Panel>
          <Panel className="px-3 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
              Flagged for Review
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums text-amber-700">
                {marketplaceAnalytics.flaggedCount}
              </span>
              <span className="text-xs text-ink-muted">
                of {marketplaceAnalytics.totalCount} total reviews
              </span>
            </div>
          </Panel>
          <Panel className="px-3 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
              Hidden Reviews
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums text-ink">
                {marketplaceAnalytics.hiddenCount}
              </span>
              <span className="text-xs text-ink-muted">soft-deleted / moderated</span>
            </div>
          </Panel>
        </div>
      )}

      <Panel className="px-3 py-2.5">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
              <input
                type="search"
                placeholder={
                  source === 'feedback'
                    ? 'Search name, email, comment…'
                    : 'Search product, reviewer, store…'
                }
                aria-label="Search reviews"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="h-8 w-full rounded border border-hairline-strong bg-panel pl-8 pr-8 text-xs text-ink placeholder:text-ink-subtle focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {source === 'feedback' ? (
              <SegmentedControl
                label="Sentiment"
                value={sentiment}
                onChange={(v) => {
                  setSentiment(v as SentimentFilter);
                  setPage(1);
                }}
                options={SENTIMENT_OPTIONS as any}
              />
            ) : (
              <SegmentedControl
                label="Status"
                value={marketplaceFilter}
                onChange={(v) => {
                  setMarketplaceFilter(v as MarketplaceModerationFilter);
                  setPage(1);
                }}
                options={MARKETPLACE_FILTER_OPTIONS}
              />
            )}
          </div>
          <SegmentedControl
            label="Rating"
            value={rating}
            onChange={(v) => {
              setRating(v as RatingFilter);
              setPage(1);
            }}
            options={RATING_OPTIONS as any}
          />
        </div>
      </Panel>

      {!hasLoadedOnce ? (
        <TableSkeleton rows={8} columns={source === 'feedback' ? 5 : 6} />
      ) : activeRowsCount === 0 ? (
        <Panel>
          <PanelEmpty
            icon={MessageSquare}
            title="No reviews found"
            hint={
              search ||
              rating !== 'all' ||
              (source === 'feedback' ? sentiment !== 'all' : marketplaceFilter !== 'all')
                ? 'No reviews match those filters.'
                : 'No one has left a review yet.'
            }
          />
        </Panel>
      ) : source === 'feedback' ? (
        <Panel className="overflow-hidden">
          <div className={`overflow-x-auto transition-opacity ${isPageLoading ? 'opacity-60 pointer-events-none' : 'opacity-100'}`} aria-busy={isPageLoading}>
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-hairline-strong bg-panel-subtle text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-1.5">User</th>
                  <th scope="col" className="px-3 py-1.5">Rating</th>
                  <th scope="col" className="px-3 py-1.5">Sentiment</th>
                  <th scope="col" className="px-3 py-1.5">Comment</th>
                  <th scope="col" className="px-3 py-1.5">Business</th>
                  <th scope="col" className="px-3 py-1.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {reviews.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-panel-subtle">
                    <td className="px-3 py-2">
                      <div className="font-medium text-ink truncate max-w-[160px]">{r.userName || r.user?.fullName || '—'}</div>
                      <div className="truncate max-w-[160px] text-[11px] text-ink-muted">{r.userEmail || r.user?.email || '—'}</div>
                      {r.user?.subscriptionTier && (
                        <span className="mt-0.5 inline-block rounded border border-hairline bg-panel px-1 py-0 text-[10px] uppercase tracking-wider text-ink-subtle">
                          {r.user.subscriptionTier}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Stars rating={r.rating} />
                      <span className="ml-1 tabular-nums text-ink-muted">{r.rating}</span>
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill tone={sentimentTone(r.sentiment)}>{r.sentiment}</StatusPill>
                    </td>
                    <td className="max-w-[280px] px-3 py-2">
                      <p className="line-clamp-2 text-ink">{r.comment || <span className="text-ink-muted">—</span>}</p>
                      {r.tags?.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {r.tags.slice(0, 4).map((t) => (
                            <span key={t} className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-ink-muted">{t}</span>
                          ))}
                          {r.tags.length > 4 && <span className="text-[10px] text-ink-subtle">+{r.tags.length - 4}</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-ink-muted truncate max-w-[140px]">{r.business?.businessName || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-ink-muted">{formatStamp(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination && <PaginationBar pagination={pagination} onPageChange={handlePageChange} noun="reviews" isLoading={isPageLoading} pendingPage={pendingPage} />}
        </Panel>
      ) : (
        <Panel className="overflow-hidden">
          <div className={`overflow-x-auto transition-opacity ${isPageLoading ? 'opacity-60 pointer-events-none' : 'opacity-100'}`} aria-busy={isPageLoading}>
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-hairline-strong bg-panel-subtle text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-1.5">Product &amp; Store</th>
                  <th scope="col" className="px-3 py-1.5">Reviewer</th>
                  <th scope="col" className="px-3 py-1.5">Rating</th>
                  <th scope="col" className="px-3 py-1.5">Review &amp; Flag Details</th>
                  <th scope="col" className="px-3 py-1.5">Status</th>
                  <th scope="col" className="px-3 py-1.5">Date</th>
                  <th scope="col" className="px-3 py-1.5 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {marketplaceReviews.map((r) => {
                  const isHidden = Boolean(r.hiddenAt);
                  const isFlagged = Boolean(r.flaggedAt);
                  const isBusy = mutatingReviewId === r.id;

                  return (
                    <tr key={r.id} className="transition-colors hover:bg-panel-subtle align-top">
                      <td className="px-3 py-2.5 max-w-[200px]">
                        <div className="font-semibold text-ink truncate">
                          {r.product?.name || 'Unknown product'}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate">
                          {r.business?.businessName || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 max-w-[180px]">
                        <div className="font-medium text-ink truncate">
                          {r.reviewer?.fullName || 'Verified Shopper'}
                        </div>
                        <div className="text-[11px] text-ink-muted truncate">
                          {r.reviewer?.email || '—'}
                        </div>
                        {r.reviewer?.role && (
                          <span className="mt-0.5 inline-block rounded border border-hairline bg-panel px-1 py-0 text-[10px] uppercase tracking-wider text-ink-subtle">
                            {r.reviewer.role}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <Stars rating={r.rating} />
                        <span className="ml-1 tabular-nums text-ink-muted">{r.rating}</span>
                      </td>
                      <td className="px-3 py-2.5 max-w-[300px] space-y-1.5">
                        <p className="text-ink whitespace-pre-line">
                          {r.comment || <span className="text-ink-muted">No written comment</span>}
                        </p>
                        {isFlagged && r.flagReason && (
                          <div className="flex items-start gap-1.5 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                            <Flag className="h-3 w-3 shrink-0 mt-0.5 text-amber-700" />
                            <span>Flag: {r.flagReason}</span>
                          </div>
                        )}
                        {r.ownerReply && (
                          <div className="rounded border border-hairline bg-panel-subtle px-2 py-1 text-[11px] text-ink-muted">
                            Seller reply: {r.ownerReply}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <StatusPill tone={isHidden ? 'danger' : 'success'}>
                            {isHidden ? 'Hidden' : 'Visible'}
                          </StatusPill>
                          {isFlagged && <StatusPill tone="warning">Flagged</StatusPill>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-ink-muted">
                        {formatStamp(r.createdAt)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleHide(r)}
                          className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                            isHidden
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          {isHidden ? (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              {isBusy ? 'Restoring…' : 'Unhide'}
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              {isBusy ? 'Hiding…' : 'Hide'}
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pagination && <PaginationBar pagination={pagination} onPageChange={handlePageChange} noun="reviews" isLoading={isPageLoading} pendingPage={pendingPage} />}
        </Panel>
      )}
    </div>
  );
}
