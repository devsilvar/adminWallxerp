import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminCacFilings from '../AdminCacFilings';
import api from '@/lib/axios';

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

const sampleRow = {
  id: 'cac-admin-1',
  userId: 'user-1',
  proposedName: 'Adaeze Craft Studios',
  alternateName: 'Adaeze Artisans',
  natureOfBusiness: 'Fashion, Apparel & Accessories',
  status: 'submitted',
  avCode: 'AV-BN-2026-1001',
  bnNumber: null,
  feeAmount: 35000,
  paymentStatus: 'paid',
  dossierEmailStatus: 'sent',
  queryReason: null,
  responseMessage: null,
  certificateKey: null,
  businessInfo: {
    email: 'studio@adaeze.ng',
    phone: '08031234567',
    address: 'Plot 14 Allen Avenue, Ikeja',
    city: 'Ikeja',
    state: 'Lagos',
    commencementDate: '2026-06-01',
  },
  proprietors: [
    {
      fullName: 'Adaeze Nwosu',
      nationality: 'Nigerian',
      dateOfBirth: '1991-05-14',
      sex: 'female',
      email: 'adaeze@adaeze.ng',
      phone: '08031234567',
      address: '8 Glover Road, Ikoyi',
      city: 'Ikoyi',
      state: 'Lagos',
      occupation: 'Designer',
      idType: 'nin_slip',
      idNumberLast4: '12345674819',
    },
  ],
  documents: {
    idDocument: {
      key: 'cac/user-1/cac-admin-1/idDocument-1.png',
      filename: 'nin-slip.png',
      mimeType: 'image/png',
      sizeBytes: 12000,
      uploadedAt: '2026-12-20T10:00:00.000Z',
    },
    passportPhoto: null,
    signature: null,
  },
  documentUrls: {
    idDocument: 'https://spaces.example.test/idDocument-1.png',
    passportPhoto: null,
    signature: null,
    certificate: null,
  },
  user: {
    id: 'user-1',
    email: 'adaeze@adaeze.ng',
    fullName: 'Adaeze Nwosu',
  },
  submittedAt: '2026-12-21T10:00:00.000Z',
  createdAt: '2026-12-20T09:00:00.000Z',
  updatedAt: '2026-12-21T10:00:00.000Z',
};

describe('AdminCacFilings Queue & Decision Drawer', () => {
  const apiMock = api as unknown as {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/admin/cac/applications') {
        return Promise.resolve({
          data: {
            success: true,
            data: [sampleRow],
            pagination: { page: 1, limit: 20, total: 1, totalPages: 1, hasPrev: false, hasNext: false },
          },
        });
      }
      if (url === '/admin/cac/applications/cac-admin-1') {
        return Promise.resolve({
          data: { success: true, data: sampleRow },
        });
      }
      return Promise.resolve({ data: { success: true, data: null } });
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('lists filings, opens dossier drawer, and records three-branch Query decision', async () => {
    apiMock.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          ...sampleRow,
          status: 'queried',
          queryReason: 'Upload a sharper NIN slip scan.',
          responseMessage: 'Upload a sharper NIN slip scan.',
        },
        message: 'CAC filing marked as queried',
      },
    });

    render(
      <MemoryRouter initialEntries={['/admin/cac']}>
        <Routes>
          <Route path="/admin/cac" element={<AdminCacFilings />} />
          <Route path="/admin/cac/:id" element={<AdminCacFilings />} />
        </Routes>
      </MemoryRouter>,
    );

    const row = await screen.findByTestId('admin-cac-row-cac-admin-1');
    expect(row).toHaveTextContent('Adaeze Craft Studios');
    expect(row).toHaveTextContent('AV-BN-2026-1001');

    fireEvent.click(row);
    const drawer = await screen.findByTestId('admin-cac-detail-drawer');
    expect(drawer).toHaveTextContent('Plot 14 Allen Avenue, Ikeja');
    expect(drawer).toHaveTextContent('nin-slip.png');

    fireEvent.click(screen.getByTestId('cac-decision-tab-query'));
    const msgInput = screen.getByLabelText(/Decision Message/i);
    fireEvent.change(msgInput, { target: { value: 'Upload a sharper NIN slip scan.' } });

    fireEvent.click(screen.getByTestId('admin-cac-submit-decision'));

    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith(
        '/admin/cac/applications/cac-admin-1/decision',
        {
          decision: 'query',
          message: 'Upload a sharper NIN slip scan.',
        },
      );
    });
  });
});
