import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import toast from 'react-hot-toast';

import api from '@/lib/axios.ts';
import { AdminCurrency } from '@/pages/admin/AdminCurrency.tsx';

vi.mock('@/lib/axios.ts', () => ({
  default: {
    get: vi.fn(),
    put: vi.fn(),
  },
  getErrorMessage: vi.fn((err: unknown, fallback?: string) => {
    const e = err as { response?: { data?: { error?: { message?: string } } }; message?: string };
    return e?.response?.data?.error?.message || e?.message || fallback || 'Error occurred';
  }),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const sampleRows = [
  { currency: 'NGN', apiRate: 1, override: null, editable: false },
  { currency: 'USD', apiRate: 1400.25, override: null, editable: true },
  {
    currency: 'GBP',
    apiRate: 1805.5,
    override: {
      rate: 1950,
      enabled: true,
      updatedAt: '2026-12-14T10:00:00.000Z',
      updatedBy: 'admin-1',
    },
    editable: true,
  },
];

describe('AdminCurrency Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state then renders loaded currency rows from GET /admin/settings/fx', async () => {
    let resolveGet!: (val: unknown) => void;
    const pending = new Promise((resolve) => {
      resolveGet = resolve;
    });
    vi.mocked(api.get).mockReturnValueOnce(pending as never);

    const { container } = render(<AdminCurrency />);

    // Loading skeleton shown before GET resolves
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument();

    resolveGet({ data: { success: true, data: { base: 'NGN', rows: sampleRows } } });

    expect(await screen.findByText('USD')).toBeInTheDocument();
    expect(screen.getByText('US Dollar')).toBeInTheDocument();
    expect(screen.getByText('1400.25')).toBeInTheDocument();
    expect(screen.getByText('OVERRIDDEN')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Overrides replace live rates for all users on their next rate refresh (clients cache for up to 6 hours).'
      )
    ).toBeInTheDocument();
  });

  it('renders ErrorState on fetch failure and retries on clicking Retry', async () => {
    const user = userEvent.setup();
    vi.mocked(api.get)
      .mockRejectedValueOnce(new Error('Server unavailable'))
      .mockResolvedValueOnce({
        data: { success: true, data: { base: 'NGN', rows: sampleRows } },
      } as never);

    render(<AdminCurrency />);

    expect(await screen.findByText('Server unavailable')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText('USD')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('renders NGN row as fixed read-only with no input or action buttons', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: true, data: { base: 'NGN', rows: sampleRows } },
    } as never);

    render(<AdminCurrency />);

    await screen.findByText('NGN');
    const ngnRow = screen.getByText('NGN').closest('tr')!;
    expect(within(ngnRow).getAllByText('1.000000').length).toBeGreaterThanOrEqual(2);
    expect(within(ngnRow).queryByRole('textbox')).toBeNull();
    expect(within(ngnRow).queryByRole('button', { name: /save/i })).toBeNull();
    expect(within(ngnRow).queryByRole('button', { name: /clear/i })).toBeNull();
  });

  it('saves override with parsed number via PUT /admin/settings/fx/:currency', async () => {
    const user = userEvent.setup();
    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: { success: true, data: { base: 'NGN', rows: sampleRows } },
      } as never)
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            base: 'NGN',
            rows: [
              sampleRows[0],
              {
                currency: 'USD',
                apiRate: 1400.25,
                override: {
                  rate: 1600,
                  enabled: true,
                  updatedAt: '2026-12-14T11:00:00.000Z',
                  updatedBy: 'admin-1',
                },
                editable: true,
              },
              sampleRows[2],
            ],
          },
        },
      } as never);
    vi.mocked(api.put).mockResolvedValueOnce({
      data: { success: true, data: { currency: 'USD', rate: 1600, enabled: true } },
    } as never);

    render(<AdminCurrency />);

    const usdInput = await screen.findByLabelText('Override rate for USD');
    await user.clear(usdInput);
    await user.type(usdInput, '1600');

    const usdRow = usdInput.closest('tr')!;
    await user.click(within(usdRow).getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/admin/settings/fx/USD', {
        rate: 1600,
        enabled: true,
      });
    });
    expect(toast.success).toHaveBeenCalledWith('USD override saved.');
  });

  it('clears override with { enabled: false } only via PUT', async () => {
    const user = userEvent.setup();
    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: { success: true, data: { base: 'NGN', rows: sampleRows } },
      } as never)
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            base: 'NGN',
            rows: [
              sampleRows[0],
              sampleRows[1],
              {
                currency: 'GBP',
                apiRate: 1805.5,
                override: {
                  rate: 1950,
                  enabled: false,
                  updatedAt: '2026-12-14T11:05:00.000Z',
                  updatedBy: 'admin-1',
                },
                editable: true,
              },
            ],
          },
        },
      } as never);
    vi.mocked(api.put).mockResolvedValueOnce({
      data: { success: true, data: { currency: 'GBP', rate: 1950, enabled: false } },
    } as never);

    render(<AdminCurrency />);

    const gbpInput = await screen.findByLabelText('Override rate for GBP');
    const gbpRow = gbpInput.closest('tr')!;
    await user.click(within(gbpRow).getByRole('button', { name: /clear/i }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/admin/settings/fx/GBP', {
        enabled: false,
      });
    });
    expect(toast.success).toHaveBeenCalledWith('GBP reverted to live API rate.');
    expect(await screen.findByText('DISABLED')).toBeInTheDocument();
  });

  it('renders em-dash and warning banner when live API rate is null', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          base: 'NGN',
          rows: [
            { currency: 'NGN', apiRate: 1, override: null, editable: false },
            { currency: 'USD', apiRate: null, override: null, editable: true },
          ],
        },
      },
    } as never);

    render(<AdminCurrency />);

    expect(
      await screen.findByText('Live rate unavailable — override (if any) still applies')
    ).toBeInTheDocument();
    const usdRow = screen.getByText('USD').closest('tr')!;
    expect(within(usdRow).getByText('—')).toBeInTheDocument();
    expect(within(usdRow).getByRole('button', { name: /save/i })).toBeEnabled();
  });

  it('shows inline validation error and fires NO PUT on invalid rate inputs', async () => {
    const user = userEvent.setup();
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: true, data: { base: 'NGN', rows: sampleRows } },
    } as never);

    render(<AdminCurrency />);

    const usdInput = await screen.findByLabelText('Override rate for USD');
    const usdRow = usdInput.closest('tr')!;
    const saveBtn = within(usdRow).getByRole('button', { name: /save/i });

    // Empty
    await user.click(saveBtn);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an override rate.');

    // Zero
    await user.type(usdInput, '0');
    await user.click(saveBtn);
    expect(screen.getByRole('alert')).toHaveTextContent('Rate must be greater than 0.');

    // > 1,000,000
    await user.clear(usdInput);
    await user.type(usdInput, '1000001');
    await user.click(saveBtn);
    expect(screen.getByRole('alert')).toHaveTextContent('Rate cannot exceed 1,000,000.');

    // > 6 decimals
    await user.clear(usdInput);
    await user.type(usdInput, '1.1234567');
    await user.click(saveBtn);
    expect(screen.getByRole('alert')).toHaveTextContent('Rate may have at most 6 decimal places.');

    expect(api.put).not.toHaveBeenCalled();
  });
});
