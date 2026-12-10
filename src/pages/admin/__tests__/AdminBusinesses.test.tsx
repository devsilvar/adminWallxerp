import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import AdminBusinesses from '../AdminBusinesses';
import api from '@/lib/axios';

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

vi.mock('@/lib/axios', () => ({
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

describe('AdminBusinesses Directory Page', () => {
  const mockBusinesses = [
    {
      id: 'biz-1',
      businessName: 'Lagos Textiles Ltd',
      ownerName: 'Amina Bello',
      taxId: 'TIN-1001',
      businessType: 'Retail',
      merchantId: 'PMTW0000012',
      address: '14 Broad St',
      city: 'Lagos',
      state: 'Lagos',
      logoUrl: null,
      createdAt: '2026-06-01T00:00:00.000Z',
      _count: { sales: 42, invoices: 11 },
      user: {
        id: 'owner-1',
        email: 'amina@textiles.ng',
        fullName: 'Amina Bello',
        isActive: true,
      },
    },
    {
      id: 'biz-2',
      businessName: 'Kano Agro Hub',
      ownerName: '',
      taxId: null,
      businessType: 'Agriculture',
      merchantId: 'PMTW0000099',
      address: null,
      city: 'Kano',
      state: 'Kano',
      logoUrl: null,
      createdAt: '2026-06-02T00:00:00.000Z',
      _count: { sales: 8, invoices: 3 },
      user: {
        id: 'owner-2',
        email: 'kano@agro.ng',
        fullName: null,
        isActive: false,
      },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({
      data: {
        success: true,
        data: mockBusinesses,
        pagination: {
          page: 1,
          limit: 15,
          total: 47,
          totalPages: 4,
          hasNext: true,
          hasPrev: false,
        },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders honest Total Businesses KPI from pagination.total, real counts without Naira sign, and owner status pills', async () => {
    render(
      <MemoryRouter>
        <AdminBusinesses />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Lagos Textiles Ltd')).toBeInTheDocument();
    });

    // Total Businesses card uses pagination.total (47), not businesses.length (2)
    expect(screen.getByText('47')).toBeInTheDocument();
    // Real counts across page: 42 + 8 = 50 sales, 11 + 3 = 14 invoices (no ₦ prefix on sales count)
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.queryByText(/₦50/)).not.toBeInTheDocument();

    // Owner active/inactive pills
    expect(screen.getAllByText('Owner active').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Owner inactive').length).toBeGreaterThanOrEqual(2);

    // Merchant ID rendered
    expect(screen.getByText('PMTW0000012')).toBeInTheDocument();
  });

  it('links business name and Details button to /admin/businesses/:id and owner email to /admin/users/:ownerId', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/businesses']}>
        <Routes>
          <Route path='/admin/businesses' element={<AdminBusinesses />} />
          <Route path='/admin/users/:userId' element={<div>Owner Detail Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Lagos Textiles Ltd')).toBeInTheDocument();
    });

    const businessLink = screen.getByRole('link', { name: 'Lagos Textiles Ltd' });
    expect(businessLink).toHaveAttribute('href', '/admin/businesses/biz-1');

    const detailLinks = screen.getAllByRole('link', { name: /Details/i });
    expect(detailLinks).toHaveLength(2);
    expect(detailLinks[0]).toHaveAttribute('href', '/admin/businesses/biz-1');
    expect(detailLinks[1]).toHaveAttribute('href', '/admin/businesses/biz-2');

    const ownerLink1 = screen.getByRole('link', { name: 'amina@textiles.ng' });
    expect(ownerLink1).toHaveAttribute('href', '/admin/users/owner-1');

    const ownerLink2 = screen.getByRole('link', { name: 'kano@agro.ng' });
    expect(ownerLink2).toHaveAttribute('href', '/admin/users/owner-2');

    // Clicking the row navigates to business detail
    const rows = screen.getAllByRole('row');
    fireEvent.click(rows[1]);
    expect(mockNavigate).toHaveBeenCalledWith('/admin/businesses/biz-1');
    mockNavigate.mockClear();

    // Clicking owner link routes to owner detail without firing the row click handler
    fireEvent.click(ownerLink1);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText('Owner Detail Page')).toBeInTheDocument();
  });

  it('sends ownerActive on filter tabs and debounced search reset to page 1', async () => {
    render(
      <MemoryRouter>
        <AdminBusinesses />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Lagos Textiles Ltd')).toBeInTheDocument();
    });

    // Click Owner inactive filter tab
    fireEvent.click(screen.getByRole('button', { name: 'Owner inactive' }));

    await waitFor(() => {
      expect(vi.mocked(api.get)).toHaveBeenLastCalledWith('/admin/businesses', {
        params: { page: 1, limit: 15, ownerActive: false },
      });
    });

    // Navigate to page 2
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(vi.mocked(api.get)).toHaveBeenLastCalledWith('/admin/businesses', {
        params: { page: 2, limit: 15, ownerActive: false },
      });
    });

    // Type search term -> debounces 300ms and sends search + resets page to 1
    vi.useFakeTimers();
    const searchInput = screen.getByLabelText(
      'Search businesses by name, owner, email, TIN, or merchant ID'
    );
    fireEvent.change(searchInput, { target: { value: 'PMTW0000' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(310);
    });

    expect(vi.mocked(api.get)).toHaveBeenLastCalledWith('/admin/businesses', {
      params: { page: 1, limit: 15, ownerActive: false, search: 'PMTW0000' },
    });
  });

  it('shows clear-search hint when search yields zero businesses', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: mockBusinesses,
          pagination: { page: 1, limit: 15, total: 2, totalPages: 1, hasNext: false, hasPrev: false },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: [],
          pagination: { page: 1, limit: 15, total: 0, totalPages: 0, hasNext: false, hasPrev: false },
        },
      });

    render(
      <MemoryRouter>
        <AdminBusinesses />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Lagos Textiles Ltd')).toBeInTheDocument();
    });

    vi.useFakeTimers();
    const searchInput = screen.getByLabelText(
      'Search businesses by name, owner, email, TIN, or merchant ID'
    );
    fireEvent.change(searchInput, { target: { value: 'nonexistent-biz' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(310);
    });

    vi.useRealTimers();
    await waitFor(() => {
      expect(screen.getByText('No businesses found')).toBeInTheDocument();
    });
    expect(screen.getByText(/Try clearing the search query/i)).toBeInTheDocument();
  });
});
