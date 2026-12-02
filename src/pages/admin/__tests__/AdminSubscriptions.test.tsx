import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import toast from 'react-hot-toast';
import AdminSubscriptions from '../AdminSubscriptions';
import api from '@/lib/axios';
import type { RawSubscriptionDeskCounts, SubscriptionSubmission } from '@/types/index';

const sseListeners = new Map<string, Set<(evt: Record<string, unknown>) => void>>();
const mockSseOn = vi.fn((event: string, cb: (evt: Record<string, unknown>) => void) => {
  if (!sseListeners.has(event)) sseListeners.set(event, new Set());
  sseListeners.get(event)!.add(cb);
});
const mockSseOff = vi.fn((event: string, cb: (evt: Record<string, unknown>) => void) => {
  sseListeners.get(event)?.delete(cb);
});
const mockFetchStats = vi.fn();

vi.mock('@/lib/sse-client', () => ({
  getSSEClient: () => ({
    on: mockSseOn,
    off: mockSseOff,
    connect: vi.fn(),
  }),
}));

vi.mock('@/stores/admin.stats.store', () => ({
  useAdminStatsStore: {
    getState: () => ({
      fetchStats: mockFetchStats,
    }),
  },
}));

vi.mock('@/lib/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    defaults: { baseURL: '/api/v1' },
  },
  getErrorMessage: (_err: unknown, fallback: string) => fallback,
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const pendingRow: SubscriptionSubmission = {
  id: 'sub-row-1',
  userId: 'user-1',
  customerName: 'Amaka Okafor',
  email: 'amaka@example.com',
  phone: '08030001111',
  businessName: 'Amaka Retail Ltd',
  plan: 'Growth',
  tier: 'growth',
  billingCycle: 'monthly',
  amount: 12000,
  status: 'pending',
  receiptUrl: '/uploads/subscriptions/receipt-1.png',
  receiptFileName: 'receipt-1.png',
  receiptMime: 'image/png',
  paymentMethod: 'bank_transfer',
  notes: null,
  rejectionReason: null,
  reviewedBy: null,
  reviewedAt: null,
  createdAt: '2026-11-25T10:00:00.000Z',
  updatedAt: '2026-11-25T10:00:00.000Z',
};

const makeResponse = (
  counts: RawSubscriptionDeskCounts | null | undefined,
  rows: SubscriptionSubmission[] = [pendingRow],
) => ({
  data: {
    success: true,
    data: rows,
    pagination: { page: 1, limit: 20, total: rows.length, totalPages: 1 },
    counts,
  },
});

describe('AdminSubscriptions UI & Analytics Desk Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sseListeners.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders clean naira currency symbol without mojibake on table amounts and KPI totals', async () => {
    vi.mocked(api.get).mockResolvedValue(
      makeResponse({
        pending: 1,
        approved: 7,
        rejected: 0,
        totalRevenueApproved: 268000,
        planMix: {
          monthly: { count: 4, amountNaira: 48000 },
          quarterly: { count: 2, amountNaira: 100000 },
          annual: { count: 1, amountNaira: 120000 },
          other: { count: 0, amountNaira: 0 },
        },
        expiringSoon: { count: 2, windowDays: 7 },
      }),
    );

    render(<AdminSubscriptions />);

    expect((await screen.findByText(/₦12,000/)).textContent).toBe('₦12,000');
    expect(screen.getByText('₦268,000')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('â');
    expect(document.body.textContent).not.toContain('Â');
    expect(document.body.textContent).not.toContain('NaN');
  });

  it('renders all four analytics cards with approved-payments wording and hides planMix.other', async () => {
    vi.mocked(api.get).mockResolvedValue(
      makeResponse({
        pending: 1,
        approved: 7,
        rejected: 1,
        totalRevenueApproved: 283000,
        planMix: {
          monthly: { count: 4, amountNaira: 48000 },
          quarterly: { count: 2, amountNaira: 100000 },
          annual: { count: 1, amountNaira: 120000 },
          other: { count: 3, amountNaira: 15000 },
        },
        expiringSoon: { count: 5, windowDays: 14 },
      }),
    );

    render(<AdminSubscriptions />);

    expect(await screen.findByText('Expiring Soon')).toBeInTheDocument();
    expect(screen.getByText('Monthly Plans')).toBeInTheDocument();
    expect(screen.getByText('Quarterly Plans')).toBeInTheDocument();
    expect(screen.getByText('Yearly Plans')).toBeInTheDocument();

    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Paid plans ending in 14 days')).toBeInTheDocument();
    expect(screen.getByText('₦48,000 collected · approved payments')).toBeInTheDocument();
    expect(screen.getByText('₦100,000 collected · approved payments')).toBeInTheDocument();
    expect(screen.getByText('₦120,000 collected · approved payments')).toBeInTheDocument();

    expect(screen.getAllByText(/approved payments/)).toHaveLength(3);
    expect(document.body.textContent).not.toContain('Other Plans');
    expect(document.body.textContent).not.toContain('₦15,000 collected');
  });

  it('degrades gracefully when backend sends a stale or partial counts payload', async () => {
    // 1. Legacy backend omitting planMix & expiringSoon
    vi.mocked(api.get).mockResolvedValueOnce(
      makeResponse({
        pending: 2,
        approved: 5,
        rejected: 1,
        totalRevenueApproved: 50000,
      }),
    );

    render(<AdminSubscriptions />);

    expect(await screen.findByText('₦50,000')).toBeInTheDocument();
    expect(screen.getByText('Expiring Soon')).toBeInTheDocument();
    expect(screen.getByText('Yearly Plans')).toBeInTheDocument();
    expect(screen.getByText('Paid plans ending in 7 days')).toBeInTheDocument();
    expect(screen.getAllByText('₦0 collected · approved payments')).toHaveLength(3);

    cleanup();

    // 2. Null counts payload
    vi.mocked(api.get).mockResolvedValueOnce(makeResponse(null, []));
    render(<AdminSubscriptions />);

    expect(await screen.findByText('No subscription submissions found')).toBeInTheDocument();
    expect(screen.getByText('₦0')).toBeInTheDocument();

    cleanup();

    // 3. Partial nested bucket fields
    vi.mocked(api.get).mockResolvedValueOnce(
      makeResponse({
        pending: 0,
        approved: 2,
        totalRevenueApproved: 24000,
        planMix: {
          monthly: { count: 2 },
        },
      }),
    );
    render(<AdminSubscriptions />);

    expect(await screen.findByText('₦24,000')).toBeInTheDocument();
    expect(screen.getAllByText('₦0 collected · approved payments')).toHaveLength(3);
    expect(document.body.textContent).not.toContain('NaN');
  });

  it('handles tab filtering, SSE updates, API error toasts, and interval/SSE cleanup on unmount', async () => {
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

    vi.mocked(api.get).mockResolvedValue(
      makeResponse({
        pending: 1,
        approved: 1,
        rejected: 0,
        totalRevenueApproved: 12000,
        planMix: {
          monthly: { count: 1, amountNaira: 12000 },
          quarterly: { count: 0, amountNaira: 0 },
          annual: { count: 0, amountNaira: 0 },
          other: { count: 0, amountNaira: 0 },
        },
        expiringSoon: { count: 0, windowDays: 7 },
      }),
    );

    const { unmount } = render(<AdminSubscriptions />);
    await screen.findByText('Amaka Okafor');

    fireEvent.click(screen.getByRole('button', { name: /Pending \(1\)/i }));

    await waitFor(() => {
      expect(vi.mocked(api.get)).toHaveBeenCalledWith('/admin/subscriptions', {
        params: { page: 1, limit: 20, status: 'pending' },
      });
    });

    const callsBeforeSse = vi.mocked(api.get).mock.calls.length;
    await act(async () => {
      sseListeners.get('subscription_status_changed')?.forEach((cb) =>
        cb({ submissionId: 'sub-row-1', status: 'approved' }),
      );
    });

    await waitFor(() => {
      expect(vi.mocked(api.get).mock.calls.length).toBeGreaterThan(callsBeforeSse);
      expect(mockFetchStats).toHaveBeenCalledWith({ force: true });
    });

    unmount();
    expect(mockSseOff).toHaveBeenCalledWith('subscription_submitted', expect.any(Function));
    expect(mockSseOff).toHaveBeenCalledWith('subscription_status_changed', expect.any(Function));
    expect(clearIntervalSpy).toHaveBeenCalled();

    // Verify error resilience on failed API request
    vi.mocked(api.get).mockRejectedValueOnce(new Error('Network down'));
    render(<AdminSubscriptions />);
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to load subscription submissions');
    });

    clearIntervalSpy.mockRestore();
  });
});
