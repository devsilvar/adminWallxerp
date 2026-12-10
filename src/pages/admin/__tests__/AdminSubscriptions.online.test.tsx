import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import AdminSubscriptions from '../AdminSubscriptions';
import api from '@/lib/axios';
import type { SubscriptionSubmission } from '@/types/index';

vi.mock('@/lib/sse-client', () => ({
  getSSEClient: () => ({
    on: vi.fn(),
    off: vi.fn(),
    connect: vi.fn(),
  }),
}));

vi.mock('@/stores/admin.stats.store', () => ({
  useAdminStatsStore: {
    getState: () => ({
      fetchStats: vi.fn(),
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

const onlineRow: SubscriptionSubmission = {
  id: 'sub-online-1',
  userId: 'user-online-1',
  customerName: 'Tunde Adeyemi',
  email: 'tunde@example.com',
  phone: '08090001122',
  businessName: 'Tunde Electronics',
  plan: 'Business Plan',
  billingCycle: 'quarterly',
  amount: 12000,
  paymentChannel: 'online_gateway',
  gatewayProvider: 'end2endpay',
  gatewayReference: 'E2E-LIVE-REF-778899',
  processingFee: 193.5,
  grossAmount: 12193.5,
  receiptUrl: null,
  receiptFileName: null,
  receiptMime: null,
  receiptPath: null,
  status: 'approved',
  notes: 'Online payment (TRANSFER) — ref: WX-SUB-1',
  rejectionReason: null,
  reviewedBy: null,
  reviewedAt: '2026-12-10T12:00:00.000Z',
  createdAt: '2026-12-10T12:00:00.000Z',
  updatedAt: '2026-12-10T12:00:00.000Z',
};

describe('AdminSubscriptions Online Gateway Row Handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Online badge + gatewayReference without broken /receipt links or <img> 404s and hides Zenith verification box', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        success: true,
        data: [onlineRow],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        counts: {
          pending: 0,
          approved: 1,
          rejected: 0,
          totalRevenueApproved: 12000,
          planMix: {
            monthly: { count: 0, amountNaira: 0 },
            quarterly: { count: 1, amountNaira: 12000 },
            annual: { count: 0, amountNaira: 0 },
            other: { count: 0, amountNaira: 0 },
          },
          expiringSoon: { count: 0, windowDays: 7 },
        },
      },
    });

    const { container } = render(<AdminSubscriptions />);

    expect(await screen.findByText('Tunde Adeyemi')).toBeInTheDocument();
    expect(screen.getByText(/Online · end2endpay/i)).toBeInTheDocument();
    expect(screen.getByText('E2E-LIVE-REF-778899')).toBeInTheDocument();

    // Must render "Inspect" button and NOT generate any /receipt anchor link
    expect(screen.getByRole('button', { name: /Inspect/i })).toBeInTheDocument();
    expect(container.querySelector('a[href*="/receipt"]')).toBeNull();

    // Open inspector modal
    fireEvent.click(screen.getByRole('button', { name: /Inspect/i }));

    expect(await screen.findByText('Online Gateway Checkout')).toBeInTheDocument();
    expect(screen.getByText('₦193.5')).toBeInTheDocument();
    expect(screen.getByText('₦12,193.5')).toBeInTheDocument();

    // Zero <img> or <iframe> tags requesting a 404 /receipt endpoint
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();

    // Zenith Bank verification alert must be hidden on online_gateway rows
    expect(screen.queryByText(/Zenith Bank Plc Verification/i)).toBeNull();
  });
});
