import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import toast from 'react-hot-toast';

import { AdminBusinessDetail } from '../AdminBusinessDetail';
import api from '@/lib/axios.ts';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/lib/axios.ts', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('AdminBusinessDetail Page', () => {
  const fullBusinessDetail = {
    id: 'biz-101',
    userId: 'user-55',
    merchantId: 'PMTW0000042',
    businessName: 'Sunrise Bakeries Ltd',
    ownerName: 'Tunde Bakare',
    taxId: 'TIN-55443322',
    businessType: 'Food & Beverage',
    address: '21 Marina Road',
    city: 'Lagos',
    state: 'Lagos',
    logoUrl: null,
    logoPublicId: null,
    paystackCustomerCode: 'CUS_abc123',
    virtualAccountNumber: '9988776655',
    virtualAccountBank: 'Wema Bank',
    dvaFailureReason: null,
    dvaFailedAt: null,
    paystackSubaccountCode: 'ACCT_sub77',
    settlementBankCode: '058',
    settlementBankName: 'Guaranty Trust Bank',
    settlementAccountNumber: '0123456789',
    settlementAccountName: 'Sunrise Bakeries Ltd',
    settlementConnectedAt: '2026-08-01T10:00:00.000Z',
    autoSplitEnabled: true,
    payoutChangePermitted: false,
    payoutChangePermittedAt: null,
    payoutChangePermittedBy: null,
    payoutChangeUsedAt: null,
    platformCommissionPct: 1.5,
    taxSplitPercentage: 7.5,
    defaultProfitMargin: 25,
    taxReminderDay: 25,
    voucherBonusPct: 2,
    voucherAdjustmentThreshold: 50000,
    marketplaceSlotAllowance: 5,
    createdAt: '2026-07-15T09:00:00.000Z',
    updatedAt: '2026-09-01T12:00:00.000Z',
    user: {
      id: 'user-55',
      email: 'tunde@sunrise.ng',
      fullName: 'Tunde Bakare',
      phone: '+2348011223344',
      isActive: true,
      isVerified: true,
      createdAt: '2026-07-01T00:00:00.000Z',
    },
    taxProfile: null,
    _count: {
      sales: 120,
      expenses: 35,
      invoices: 48,
      customers: 60,
      members: 4,
      marketplaceProducts: 2,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderDetail = (businessId = 'biz-101') =>
    render(
      <MemoryRouter initialEntries={[`/admin/businesses/${businessId}`]}>
        <Routes>
          <Route path='/admin/businesses/:businessId' element={<AdminBusinessDetail />} />
        </Routes>
      </MemoryRouter>
    );

  it('renders grouped business fields, numeric Decimal values, owner card link, counts, nulls as em-dash, and Not completed tax profile', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: true, data: fullBusinessDetail },
    });

    renderDetail();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Sunrise Bakeries Ltd' })).toBeInTheDocument();
    });

    // Merchant ID, TIN, Address, Banking, Codes
    expect(screen.getAllByText('PMTW0000042').length).toBeGreaterThan(0);
    expect(screen.getByText('TIN-55443322')).toBeInTheDocument();
    expect(screen.getByText('21 Marina Road')).toBeInTheDocument();
    expect(screen.getByText('9988776655')).toBeInTheDocument();
    expect(screen.getByText('Wema Bank')).toBeInTheDocument();
    expect(screen.getByText('CUS_abc123')).toBeInTheDocument();
    expect(screen.getByText('ACCT_sub77')).toBeInTheDocument();
    expect(screen.getByText('0123456789')).toBeInTheDocument();

    // Numeric Decimal formatting
    expect(screen.getByText('1.50%')).toBeInTheDocument();
    expect(screen.getByText('7.50%')).toBeInTheDocument();
    expect(screen.getByText('25.00%')).toBeInTheDocument();
    expect(screen.getByText('2.00%')).toBeInTheDocument();
    expect(screen.getByText('₦50,000')).toBeInTheDocument();

    // Counts
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('35')).toBeInTheDocument();
    expect(screen.getByText('48')).toBeInTheDocument();
    expect(screen.getByText('60')).toBeInTheDocument();

    // Tax profile absent -> Not completed
    expect(screen.getByText('Not completed')).toBeInTheDocument();

    // Null fields render —
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);

    // Owner link -> /admin/users/user-55
    const ownerEmailLink = screen.getByRole('link', { name: 'tunde@sunrise.ng' });
    expect(ownerEmailLink).toHaveAttribute('href', '/admin/users/user-55');
    const openOwnerLink = screen.getByRole('link', { name: /Open Owner/i });
    expect(openOwnerLink).toHaveAttribute('href', '/admin/users/user-55');
  });

  it('toasts error and navigates back to /admin/businesses on 404', async () => {
    vi.mocked(api.get).mockRejectedValueOnce({
      response: {
        status: 404,
        data: { error: { message: 'Business not found', code: 'BUSINESS_NOT_FOUND' } },
      },
    });

    renderDetail('missing-biz');

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Business not found');
      expect(mockNavigate).toHaveBeenCalledWith('/admin/businesses', { replace: true });
    });
  });
});
