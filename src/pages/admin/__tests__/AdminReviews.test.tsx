import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminReviews from '../AdminReviews';
import api from '@/lib/axios';
import toast from 'react-hot-toast';

vi.mock('@/lib/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('Phase 6 QA Hunter: AdminReviews Source Filter & Marketplace Moderation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads UserFeedback by default and switches cleanly to Marketplace with Hide/Unhide moderation', async () => {
    let reviewHidden = false;

    vi.mocked(api.get).mockImplementation(async (url: string, cfg?: any) => {
      if (url === '/admin/reviews') {
        return {
          data: {
            data: [
              {
                id: 'fb-1',
                rating: 5,
                sentiment: 'positive',
                tags: ['Fast'],
                comment: 'Great ERP app',
                userName: 'Tolu',
                userEmail: 'tolu@example.com',
                createdAt: new Date().toISOString(),
              },
            ],
            pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
            analytics: {
              totalCount: 1,
              averageRating: 5,
              ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
              topTags: [{ tag: 'Fast', count: 1 }],
            },
          },
        } as any;
      }

      if (url === '/admin/marketplace/reviews') {
        return {
          data: {
            data: [
              {
                id: 'mr-1',
                productId: 'p-1',
                businessId: 'b-1',
                reviewerId: 'u-r1',
                rating: 2,
                comment: 'Spam link https://bad.example',
                ownerReply: 'Please contact support',
                ownerRepliedAt: new Date().toISOString(),
                flaggedAt: new Date().toISOString(),
                flagReason: 'Suspicious external link',
                hiddenAt: reviewHidden ? new Date().toISOString() : null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                product: { id: 'p-1', name: 'Solar Inverter', slug: 'solar-inverter', status: 'approved' },
                business: { id: 'b-1', businessName: 'SunPower NG' },
                reviewer: { id: 'u-r1', fullName: 'Spam Reviewer', email: 'spam@e2e.com', role: 'reviewer' },
              },
            ],
            pagination: { page: cfg?.params?.page ?? 1, limit: 20, total: 1, totalPages: 1 },
            analytics: {
              totalCount: 1,
              visibleCount: reviewHidden ? 0 : 1,
              hiddenCount: reviewHidden ? 1 : 0,
              flaggedCount: 1,
              averageRating: reviewHidden ? null : 2,
            },
          },
        } as any;
      }

      throw new Error(`Unexpected GET ${url}`);
    });

    vi.mocked(api.post).mockImplementation(async (url: string) => {
      if (url === '/admin/marketplace/reviews/mr-1/hide') {
        reviewHidden = true;
        return { data: { data: { id: 'mr-1', hiddenAt: new Date().toISOString() } } } as any;
      }
      if (url === '/admin/marketplace/reviews/mr-1/unhide') {
        reviewHidden = false;
        return { data: { data: { id: 'mr-1', hiddenAt: null } } } as any;
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    const user = userEvent.setup();
    render(<AdminReviews />);

    // Initial UserFeedback load
    await waitFor(() => {
      expect(screen.getByText('Great ERP app')).toBeInTheDocument();
    });
    expect(api.get).toHaveBeenCalledWith('/admin/reviews', { params: { page: 1, limit: 20 } });

    // Toggle Source to Marketplace
    await user.click(screen.getByRole('button', { name: 'Marketplace' }));

    await waitFor(() => {
      expect(screen.getByText('Solar Inverter')).toBeInTheDocument();
    });
    expect(screen.getByText(/Flag: Suspicious external link/)).toBeInTheDocument();
    expect(screen.getByText('Spam Reviewer')).toBeInTheDocument();

    // Filter by Flagged
    await user.click(screen.getByRole('button', { name: 'Flagged' }));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/admin/marketplace/reviews', {
        params: { page: 1, limit: 20, flagged: true },
      });
    });

    // Click Hide -> POST /admin/marketplace/reviews/mr-1/hide
    await user.click(screen.getByRole('button', { name: /Hide/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/marketplace/reviews/mr-1/hide');
      expect(toast.success).toHaveBeenCalledWith('Review hidden from marketplace');
      expect(screen.getByRole('button', { name: /Unhide/i })).toBeInTheDocument();
    });

    // Click Unhide -> POST /admin/marketplace/reviews/mr-1/unhide
    await user.click(screen.getByRole('button', { name: /Unhide/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/marketplace/reviews/mr-1/unhide');
      expect(toast.success).toHaveBeenCalledWith('Review restored to marketplace');
      expect(screen.getByRole('button', { name: /^Hide$/i })).toBeInTheDocument();
    });
  });
});
