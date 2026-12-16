import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminMarketplace from '../AdminMarketplace';
import api from '@/lib/axios';
import toast from 'react-hot-toast';

vi.mock('@/lib/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
  getErrorMessage: vi.fn((err: unknown) =>
    err instanceof Error ? err.message : 'Error',
  ),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const sampleProduct = {
  id: 'prod-001',
  businessId: 'biz-101',
  name: 'Executive Leather Briefcase',
  slug: 'executive-leather-briefcase',
  productType: 'physical',
  category: 'fashion',
  description: 'Handcrafted premium leather briefcase with brass buckles.',
  price: 75000,
  compareAtPrice: 95000,
  currency: 'NGN',
  stockQuantity: 12,
  trackInventory: true,
  attributes: { size: 'One Size', color: 'Mahogany Brown', material: 'Full Grain Leather' },
  images: [
    'https://res.cloudinary.com/wallx/image/upload/v1/marketplace/biz-101/bag-front.jpg',
    'https://res.cloudinary.com/wallx/image/upload/v1/marketplace/biz-101/bag-inside.jpg',
  ],
  contactPhone: '+234 801 234 5678',
  contactWhatsapp: '+234 801 234 5678',
  purchaseUrl: 'https://store.example.com/item/1',
  status: 'pending_approval',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  business: {
    id: 'biz-101',
    businessName: 'Lagos Leatherworks Ltd',
    city: 'Ikeja',
    state: 'Lagos',
    isVerified: true,
    user: {
      email: 'owner@lagosleather.ng',
      phone: '+234 801 234 5678',
      isVerified: true,
    },
  },
};

describe('AdminMarketplace Moderation Console (Phase 8)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockReset();
    vi.mocked(api.post).mockReset();
    vi.mocked(api.patch).mockReset();

    vi.mocked(api.get).mockImplementation((url: string, config?: unknown) => {
      if (url === '/admin/marketplace') {
        const params = (config as { params?: { status?: string } } | undefined)?.params;
        const status = params?.status || 'pending_approval';
        if (status === 'pending_approval') {
          return Promise.resolve({
            data: {
              success: true,
              data: [sampleProduct],
              pagination: { page: 1, totalPages: 1, total: 1, limit: 15 },
            },
          });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: [],
            pagination: { page: 1, totalPages: 1, total: 0, limit: 15 },
          },
        });
      }
      return Promise.reject(new Error('Unknown url'));
    });
  });

  it('renders queue header, moderation tabs, and loads pending listing', async () => {
    render(<AdminMarketplace />);

    expect(screen.getByText('Marketplace Moderation')).toBeInTheDocument();
    expect(screen.getByText('Pending Review')).toBeInTheDocument();
    expect(screen.getByText('Live Listings')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Executive Leather Briefcase')).toBeInTheDocument();
      expect(screen.getByText('Lagos Leatherworks Ltd')).toBeInTheDocument();
      expect(screen.getByText('₦75,000')).toBeInTheDocument();
      expect(screen.getByText('₦95,000')).toBeInTheDocument();
      expect(screen.getByText('Verified')).toBeInTheDocument();
    });
  });

  it('handles one-click approval with optimistic update and toast confirmation', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { success: true, message: 'Product approved successfully' },
    } as never);

    render(<AdminMarketplace />);

    await waitFor(() => {
      expect(screen.getByText('Executive Leather Briefcase')).toBeInTheDocument();
    });

    const approveButton = screen.getByRole('button', { name: /approve/i });
    fireEvent.click(approveButton);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/marketplace/prod-001/approve');
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringContaining('approved and published to marketplace')
      );
    });
  });

  it('opens rejection modal, inputs feedback reason, and submits rejection', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { success: true, message: 'Product listing rejected' },
    } as never);

    render(<AdminMarketplace />);

    await waitFor(() => {
      expect(screen.getByText('Executive Leather Briefcase')).toBeInTheDocument();
    });

    // Open reject dialog
    const rejectButton = screen.getByRole('button', { name: /^reject$/i });
    fireEvent.click(rejectButton);

    await waitFor(() => {
      expect(screen.getByText('Reject Marketplace Listing')).toBeInTheDocument();
    });

    // Enter rejection feedback
    const textarea = screen.getByPlaceholderText(/explain clearly what needs to be fixed/i);
    fireEvent.change(textarea, { target: { value: 'Product images are blurry and lack proper contrast.' } });

    // Confirm rejection
    const confirmButton = screen.getByRole('button', { name: /confirm rejection & notify merchant/i });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/marketplace/prod-001/reject', {
        reason: 'Product images are blurry and lack proper contrast.',
      });
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringContaining('Feedback emailed to merchant')
      );
    });
  });

  it('detects and flags pricing sanity issues on suspect products', async () => {
    const suspectProduct = {
      ...sampleProduct,
      id: 'prod-002',
      name: 'Glitch Item',
      price: 0,
      compareAtPrice: 500,
      images: [],
    };

    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        success: true,
        data: [suspectProduct],
        pagination: { page: 1, totalPages: 1, total: 1, limit: 15 },
      },
    } as never);

    render(<AdminMarketplace />);

    await waitFor(() => {
      expect(screen.getByText('Glitch Item')).toBeInTheDocument();
      expect(screen.getByText('Zero or Negative Price')).toBeInTheDocument();
      expect(screen.getByText('No Product Images')).toBeInTheDocument();
    });
  });

  it('opens full technical inspector modal on clicking View Full Details', async () => {
    render(<AdminMarketplace />);

    await waitFor(() => {
      expect(screen.getByText('Executive Leather Briefcase')).toBeInTheDocument();
    });

    const inspectBtn = screen.getByRole('button', { name: /view full details/i });
    fireEvent.click(inspectBtn);

    await waitFor(() => {
      expect(screen.getByText(/Slug: \/p\/executive-leather-briefcase/i)).toBeInTheDocument();
      expect(screen.getByText('Full Technical Specifications')).toBeInTheDocument();
      expect(screen.getAllByText('Full Grain Leather').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('sends If-Match ETag header on approve when version is present and refreshes queue on 409 conflict', async () => {
    const versionedProduct = { ...sampleProduct, version: 4 };
    vi.mocked(api.get).mockImplementation((url: string, config?: unknown) => {
      if (url === '/admin/marketplace') {
        const params = (config as { params?: { status?: string } } | undefined)?.params;
        const status = params?.status || 'pending_approval';
        if (status === 'pending_approval') {
          return Promise.resolve({
            data: {
              success: true,
              data: [versionedProduct],
              pagination: { page: 1, totalPages: 1, total: 1, limit: 15 },
            },
          });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: [],
            pagination: { page: 1, totalPages: 1, total: 0, limit: 15 },
          },
        });
      }
      return Promise.reject(new Error('Unknown url'));
    });

    vi.mocked(api.post).mockRejectedValueOnce({
      response: {
        status: 409,
        data: { error: { message: 'This listing was modified elsewhere. Please refresh and try again.' } },
      },
    } as never);

    render(<AdminMarketplace />);

    await waitFor(() => {
      expect(screen.getByText('Executive Leather Briefcase')).toBeInTheDocument();
    });

    const initialGetCount = vi.mocked(api.get).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /approve/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/admin/marketplace/prod-001/approve',
        undefined,
        { headers: { 'If-Match': '"4"' } }
      );
      expect(toast.error).toHaveBeenCalledWith(
        'This listing was modified elsewhere. Please refresh and try again.'
      );
      expect(vi.mocked(api.get).mock.calls.length).toBeGreaterThan(initialGetCount);
    });
  });

  it('lists categories and shared specs, supports creating a custom category via picker, and refreshes after shared spec edits', async () => {
    const sharedBrandAttr = {
      id: 'attr-brand',
      key: 'brand',
      label: 'Brand',
      type: 'text' as const,
      required: true,
      integer: null,
      min: null,
      max: null,
      maxLength: 80,
      options: null,
      placeholder: 'e.g. Apple, Samsung',
      defaultValue: null,
      filterable: true,
      isActive: true,
      attachedCategories: [{ id: 'cat-sys-fashion', slug: 'fashion', label: 'Fashion & Apparel', isSystem: true }],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const sharedStorageAttr = {
      id: 'attr-storage',
      key: 'storage',
      label: 'Storage',
      type: 'select' as const,
      required: false,
      integer: null,
      min: null,
      max: null,
      maxLength: null,
      options: ['64GB', '128GB'],
      placeholder: null,
      defaultValue: null,
      filterable: true,
      isActive: true,
      attachedCategories: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const seededSystemCategory = {
      id: 'cat-sys-fashion',
      slug: 'fashion',
      label: 'Fashion & Apparel',
      description: 'Clothing and accessories',
      defaultProductType: null,
      attributeDefinitions: [
        {
          key: 'size',
          label: 'Size',
          type: 'text',
          required: true,
          maxLength: 20,
          filterable: false,
          sortOrder: 1,
        },
      ],
      attachments: [],
      sortOrder: 1,
      isActive: true,
      isSystem: true,
      productCount: 4,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    let categoriesResponse = [seededSystemCategory];

    vi.mocked(api.get).mockImplementation((url: string, config?: unknown) => {
      if (url === '/admin/marketplace/categories') {
        return Promise.resolve({
          data: { success: true, data: categoriesResponse },
        } as never);
      }
      if (url === '/admin/marketplace/attributes') {
        return Promise.resolve({
          data: { success: true, data: [sharedBrandAttr, sharedStorageAttr] },
        } as never);
      }
      if (url === '/admin/marketplace') {
        const params = (config as { params?: { status?: string } } | undefined)?.params;
        const status = params?.status || 'pending_approval';
        return Promise.resolve({
          data: {
            success: true,
            data: status === 'pending_approval' ? [sampleProduct] : [],
            pagination: {
              page: 1,
              totalPages: 1,
              total: status === 'pending_approval' ? 1 : 0,
              limit: 15,
            },
          },
        } as never);
      }
      if (url === '/admin/marketplace/slots') {
        return Promise.resolve({
          data: {
            success: true,
            data: [],
            pagination: { page: 1, totalPages: 1, total: 0, limit: 15 },
          },
        } as never);
      }
      return Promise.reject(new Error('Unknown url'));
    });

    const createdPhonesCat = {
      id: 'cat-custom-phones',
      slug: 'phones-tablets',
      label: 'Phones & Tablets',
      description: 'Mobile devices',
      defaultProductType: 'physical' as const,
      attributeDefinitions: [
        {
          key: 'brand',
          label: 'Brand',
          type: 'text',
          required: true,
          filterable: true,
          sortOrder: 1,
        },
        {
          key: 'storage',
          label: 'Storage',
          type: 'select',
          required: false,
          options: ['64GB', '128GB'],
          filterable: true,
          sortOrder: 2,
        },
      ],
      attachments: [],
      sortOrder: 10,
      isActive: true,
      isSystem: false,
      productCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    vi.mocked(api.post).mockResolvedValueOnce({
      data: { success: true, data: createdPhonesCat },
    });

    vi.mocked(api.patch).mockResolvedValueOnce({
      data: {
        success: true,
        data: { ...sharedStorageAttr, options: ['64GB', '128GB', '256GB'] },
      },
    });

    render(<AdminMarketplace />);

    await waitFor(() => {
      expect(screen.getByText('Executive Leather Briefcase')).toBeInTheDocument();
    });

    // Switch to Categories tab
    fireEvent.click(screen.getByRole('button', { name: 'Categories' }));

    await waitFor(() => {
      expect(screen.getByText('Marketplace Categories (1)')).toBeInTheDocument();
      expect(screen.getByText('Fashion & Apparel')).toBeInTheDocument();
      expect(screen.getByText('4 listings')).toBeInTheDocument();
    });

    // System category identity lock enforced in Edit modal
    fireEvent.click(screen.getByRole('button', { name: 'Edit Fashion & Apparel' }));
    expect(screen.getByLabelText(/URL Slug/i)).toBeDisabled();
    expect(screen.getByLabelText(/Active category/i)).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Open Add Category modal and multi-select Brand & Storage from shared library
    fireEvent.click(screen.getByRole('button', { name: /Add Category/i }));
    fireEvent.change(screen.getByLabelText(/Category Label/i), {
      target: { value: 'Phones & Tablets' },
    });
    expect(screen.getByLabelText(/URL Slug/i)).toHaveValue('phones-tablets');

    fireEvent.change(screen.getByLabelText(/Default Product Type/i), {
      target: { value: 'physical' },
    });

    fireEvent.click(screen.getByLabelText(/Brand/i));
    fireEvent.click(screen.getByLabelText(/Storage/i));
    fireEvent.click(screen.getByRole('button', { name: /Create Category/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/admin/marketplace/categories',
        expect.objectContaining({
          slug: 'phones-tablets',
          label: 'Phones & Tablets',
          defaultProductType: 'physical',
          attachments: [
            expect.objectContaining({ attributeId: 'attr-brand', required: true, sortOrder: 1 }),
            expect.objectContaining({ attributeId: 'attr-storage', required: false, sortOrder: 2 }),
          ],
        }),
      );
      expect(screen.getByText('Phones & Tablets')).toBeInTheDocument();
    });

    // Switch to Specification Library sub-view and edit Storage options
    categoriesResponse = [seededSystemCategory, createdPhonesCat];
    fireEvent.click(screen.getByRole('button', { name: /Specification Library/i }));
    expect(
      await screen.findByRole('heading', { name: 'Specification Library (2)' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit specification Storage' }));
    fireEvent.change(screen.getByLabelText(/Options/i), {
      target: { value: '64GB, 128GB, 256GB' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Specification' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/admin/marketplace/attributes/attr-storage',
        expect.objectContaining({
          options: ['64GB', '128GB', '256GB'],
        }),
      );
    });
  });

  it('warns when editing a custom category with existing listings and toggles active state via PATCH', async () => {
    const customCategory = {
      id: 'cat-custom-phones',
      slug: 'phones-tablets',
      label: 'Phones & Tablets',
      description: null,
      defaultProductType: 'physical',
      attributeDefinitions: [],
      sortOrder: 9,
      isActive: true,
      isSystem: false,
      productCount: 3,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/admin/marketplace/categories') {
        return Promise.resolve({ data: { success: true, data: [customCategory] } } as never);
      }
      return Promise.resolve({
        data: {
          success: true,
          data: [],
          pagination: { page: 1, totalPages: 1, total: 0, limit: 15 },
        },
      } as never);
    });

    vi.mocked(api.patch).mockResolvedValueOnce({
      data: {
        success: true,
        data: { ...customCategory, isActive: false },
      },
    } as never);

    render(<AdminMarketplace />);

    fireEvent.click(screen.getByRole('button', { name: 'Categories' }));

    await waitFor(() => {
      expect(screen.getByText('Phones & Tablets')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Phones & Tablets' }));
    expect(
      screen.getByText(/3 existing listings currently use this category/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByRole('button', { name: 'Disable' }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/admin/marketplace/categories/cat-custom-phones',
        { isActive: false },
      );
      expect(screen.getByRole('button', { name: 'Enable' })).toBeInTheDocument();
    });
  });

  it('BUG-3 regression: shows loading skeleton instead of empty state while initial categories fetch is in flight', async () => {
    let resolveCats!: (val: { data: { success: boolean; data: unknown[] } }) => void;
    const pendingCats = new Promise<{ data: { success: boolean; data: unknown[] } }>((res) => {
      resolveCats = res;
    });

    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/admin/marketplace/categories') {
        return pendingCats as ReturnType<typeof api.get>;
      }
      return Promise.resolve({
        data: {
          success: true,
          data: [],
          pagination: { page: 1, totalPages: 1, total: 0, limit: 15 },
        },
      } as never);
    });

    render(<AdminMarketplace />);
    fireEvent.click(screen.getByRole('button', { name: 'Categories' }));

    expect(screen.queryByText('No Categories Configured')).not.toBeInTheDocument();

    resolveCats({ data: { success: true, data: [] } });
    expect(await screen.findByText('No Categories Configured')).toBeInTheDocument();
  });
});
