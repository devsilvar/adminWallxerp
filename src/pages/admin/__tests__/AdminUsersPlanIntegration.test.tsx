import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import AdminUsers from '../AdminUsers';
import api from '@/lib/axios';

// Mock api
vi.mock('@/lib/axios', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
  getErrorMessage: (err: { message?: string } | undefined) => err?.message || 'Error occurred',
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('AdminUsers Directory Page', () => {
  const mockUsers = [
    {
      id: 'u-1',
      email: 'founder@starter.ng',
      fullName: 'Adaeze Nwosu',
      role: 'user',
      isVerified: true,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      _count: { businesses: 1 },
      autoPayoutEnabled: false,
      subscriptionTier: 'starter',
      subscriptionExpiresAt: new Date(Date.now() + 20 * 86400000).toISOString(),
      trialEndsAt: null,
    },
    {
      id: 'u-2',
      email: 'corp@enterprise.ng',
      fullName: null,
      role: 'user',
      isVerified: true,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      _count: { businesses: 5 },
      autoPayoutEnabled: true,
      subscriptionTier: 'scale_up',
      subscriptionExpiresAt: null,
      trialEndsAt: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({
      data: {
        success: true,
        data: mockUsers,
        pagination: { page: 1, limit: 15, total: 2, totalPages: 1, hasNext: false, hasPrev: false },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the Plan column header and correct status badges for each user', async () => {
    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('columnheader', { name: 'Plan' })).toBeInTheDocument();
    });

    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByText('founder@starter.ng')).toBeInTheDocument();
    expect(screen.getByText('Adaeze Nwosu')).toBeInTheDocument();
    expect(screen.getByText('Starter')).toBeInTheDocument();

    expect(screen.getByText('corp@enterprise.ng')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Scale-Up')).toBeInTheDocument();
  });

  it('renders direct navigation links to the dedicated User Details page without opening a modal', async () => {
    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('founder@starter.ng')).toBeInTheDocument();
    });

    const detailLinks = screen.getAllByRole('link', { name: /Details/i });
    expect(detailLinks.length).toBe(2);

    expect(detailLinks[0]).toHaveAttribute('href', '/admin/users/u-1');
    expect(detailLinks[1]).toHaveAttribute('href', '/admin/users/u-2');

    const emailLink1 = screen.getByRole('link', { name: 'founder@starter.ng' });
    expect(emailLink1).toHaveAttribute('href', '/admin/users/u-1');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('resolves legacy quarterly, monthly, and trial tiers via canonicalTier', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        success: true,
        data: [
          { ...mockUsers[0], id: 'u-q', email: 'q@ng.test', subscriptionTier: 'quarterly' },
          { ...mockUsers[0], id: 'u-m', email: 'm@ng.test', subscriptionTier: 'monthly' },
          { ...mockUsers[0], id: 'u-t', email: 't@ng.test', subscriptionTier: 'trial' },
        ],
        pagination: { page: 1, limit: 15, total: 3, totalPages: 1, hasNext: false, hasPrev: false },
      },
    });

    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('q@ng.test')).toBeInTheDocument();
    });

    // 'Business' matches Business badge, 'Starter' matches Starter badge, 'Free Trial' matches trial badge
    expect(screen.getByText('Business')).toBeInTheDocument();
    expect(screen.getByText('Starter')).toBeInTheDocument();
    expect(screen.getByText('Free Trial')).toBeInTheDocument();
  });

  it('debounces search input, sends search param, and resets to page 1', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        success: true,
        data: mockUsers,
        pagination: { page: 1, limit: 15, total: 30, totalPages: 2, hasNext: true, hasPrev: false },
      },
    });

    render(
      <MemoryRouter>
        <AdminUsers />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('founder@starter.ng')).toBeInTheDocument();
    });

    // Navigate to page 2 first
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(vi.mocked(api.get)).toHaveBeenLastCalledWith('/admin/users', {
        params: { page: 2, limit: 15 },
      });
    });

    // Type search query -> debounces 300ms and resets to page 1
    vi.useFakeTimers();
    const searchBox = screen.getByLabelText('Search users by email, phone, or full name');
    fireEvent.change(searchBox, { target: { value: '  Adaeze  ' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(310);
    });

    expect(vi.mocked(api.get)).toHaveBeenLastCalledWith('/admin/users', {
      params: { page: 1, limit: 15, search: 'Adaeze' },
    });
  });
});
