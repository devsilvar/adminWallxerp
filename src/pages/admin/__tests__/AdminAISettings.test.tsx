import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import AdminAISettings, { buildDeploymentSeedEntries } from '../AdminAISettings';
import api from '@/lib/axios';
import type {
  AdminAIPoolEntry,
  AIOverviewResponse,
  AiSettingsDTO,
} from '@/services/ai-pool.service';

vi.mock('@/lib/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const baseSettings: AiSettingsDTO = {
  id: 'default',
  enabled: true,
  strategy: 'least_load',
  maxReplyTokens: 450,
  maxHistoryTurns: 3,
  requestBudgetMs: 12000,
  perAttemptTimeoutMs: 6000,
  cooldownBaseSeconds: 60,
  updatedAt: '2026-11-28T10:00:00.000Z',
  updatedBy: 'admin-1',
};

function makeEntry(overrides: Partial<AdminAIPoolEntry> = {}): AdminAIPoolEntry {
  return {
    id: 'entry-1',
    label: 'Groq Primary',
    name: 'Groq Primary',
    accountLabel: 'acct-shared',
    provider: 'groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'qwen/qwen3.8-27b',
    temperature: 0.3,
    maxTokens: 1024,
    priority: 10,
    isEnabled: true,
    hasApiKey: true,
    maskedApiKey: 'gsk_12••••••••abcd',
    isLocalEndpoint: false,
    rpmLimit: 30,
    tpmLimit: 6000,
    dailyRequestLimit: 1000,
    cooldownUntil: null,
    cooldownRemainingSeconds: 0,
    consecutiveFailures: 0,
    lastErrorCode: null,
    lastErrorAt: null,
    lastErrorMessage: null,
    usageWindowStartedAt: null,
    requestsInWindow: 2,
    tokensInWindow: 300,
    todayStartedAt: null,
    requestsToday: 12,
    lastServedAt: null,
    createdAt: '2026-11-28T09:00:00.000Z',
    updatedAt: '2026-11-28T09:00:00.000Z',
    updatedBy: 'admin-1',
    healthStatus: 'healthy',
    ...overrides,
  };
}

function makeOverview(
  entries: AdminAIPoolEntry[],
  settingsOverrides: Partial<AiSettingsDTO> = {}
): AIOverviewResponse {
  return {
    settings: { ...baseSettings, ...settingsOverrides },
    entries,
    capacitySnapshot: {
      totalEntries: entries.length,
      enabledEntries: entries.filter((e) => e.isEnabled).length,
      healthyEntries: entries.filter((e) => e.isEnabled && e.healthStatus === 'healthy').length,
      coolingDownEntries: entries.filter((e) => e.isEnabled && e.healthStatus === 'cooling_down')
        .length,
      unconfiguredEntries: entries.filter((e) => e.isEnabled && e.healthStatus === 'unconfigured')
        .length,
      totalRpmCapacity: 60,
      usedRpmInWindow: 2,
      totalDailyCapacity: 2000,
      usedRequestsToday: 12,
    },
  };
}

describe('AdminAISettings Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders pool entries with masked keys, health pills, and warns on shared enabled accountLabel', async () => {
    const e1 = makeEntry({ id: 'e1', label: 'Groq Key 1', accountLabel: 'Groq-Team' });
    const e2 = makeEntry({
      id: 'e2',
      label: 'Groq Key 2',
      accountLabel: 'groq-team',
      priority: 20,
      healthStatus: 'cooling_down',
      cooldownRemainingSeconds: 42,
      lastErrorCode: 'RATE_LIMIT',
      lastErrorMessage: '429 Too Many Requests',
    });

    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: makeOverview([e1, e2]) },
    });

    render(<AdminAISettings />);

    await waitFor(() => {
      expect(screen.getByText('Groq Key 1')).toBeInTheDocument();
    });

    expect(screen.getByText('Groq Key 2')).toBeInTheDocument();
    expect(screen.getAllByText('gsk_12••••••••abcd')).toHaveLength(2);
    expect(screen.getByText('Healthy')).toBeInTheDocument();
    expect(screen.getByText('Cooling (42s)')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Shared account label detected across enabled entries/i
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/2 enabled entries/);
  });

  it('toggles kill switch and changes routing strategy via PATCH /admin/settings/ai', async () => {
    const e1 = makeEntry();
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: makeOverview([e1]) },
    });
    (api.patch as ReturnType<typeof vi.fn>).mockImplementation(async (_url, body) => ({
      data: { success: true, data: { ...baseSettings, ...body } },
    }));

    render(<AdminAISettings />);
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: /Global AI Assistant Enabled/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('switch', { name: /Global AI Assistant Enabled/i }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/admin/settings/ai', { enabled: false });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Round Robin' }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/admin/settings/ai', { strategy: 'round_robin' });
    });
  });

  it('edits an existing entry without overwriting stored key when blank', async () => {
    const e1 = makeEntry({ id: 'e1', label: 'Primary Groq', priority: 10 });
    const e2 = makeEntry({ id: 'e2', label: 'Backup Gemini', provider: 'gemini', model: 'gemini-2.5-flash', priority: 20, accountLabel: null });

    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: makeOverview([e1, e2]) },
    });
    (api.put as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: e1 },
    });

    render(<AdminAISettings />);
    await waitFor(() => {
      expect(screen.getByText('Primary Groq')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Edit Primary Groq' }));
    const editDialog = screen.getByRole('dialog');
    const keyInput = within(editDialog).getByLabelText(/^API Key/i) as HTMLInputElement;
    expect(keyInput.value).toBe('');

    fireEvent.change(within(editDialog).getByLabelText('Entry Label'), {
      target: { value: 'Primary Groq Renamed' },
    });
    fireEvent.click(within(editDialog).getByText('Save Changes'));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        '/admin/settings/ai/entries/e1',
        expect.not.objectContaining({ apiKey: expect.anything() })
      );
    });
    expect(api.put).toHaveBeenCalledWith(
      '/admin/settings/ai/entries/e1',
      expect.objectContaining({ label: 'Primary Groq Renamed' })
    );
  });

  it('adds a new pool entry using a provider preset', async () => {
    const e1 = makeEntry({ id: 'e1', label: 'Primary Groq', priority: 10 });

    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: makeOverview([e1]) },
    });
    (api.post as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: e1 },
    });

    render(<AdminAISettings />);
    await waitFor(() => {
      expect(screen.getByText('Primary Groq')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Add Entry'));
    const modalDialog = screen.getByRole('dialog');
    fireEvent.change(within(modalDialog).getByLabelText('Entry Label'), {
      target: { value: 'New OpenRouter Node' },
    });
    fireEvent.click(within(modalDialog).getByText(/OpenRouter · Free/i));
    fireEvent.click(within(modalDialog).getByText('Add Entry'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/admin/settings/ai/entries',
        expect.objectContaining({
          label: 'New OpenRouter Node',
          provider: 'openrouter',
          baseUrl: 'https://openrouter.ai/api/v1',
          model: 'z-ai/glm-5.2:free',
        })
      );
    });
  });

  it('supports enable/disable, reorder, test, test-all, reset-health, delete, and seeding 9 valid presets', async () => {
    const e1 = makeEntry({ id: 'e1', label: 'Node A', priority: 10, accountLabel: null });
    const e2 = makeEntry({ id: 'e2', label: 'Node B', priority: 20, accountLabel: null });

    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: makeOverview([e1, e2]) },
    });
    (api.put as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { success: true, data: e1 } });
    (api.post as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { success: true, data: { success: true, latencyMs: 55, total: 2, passed: 2, failed: 0, results: [] } },
    });
    (api.delete as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { success: true } });

    render(<AdminAISettings />);
    await waitFor(() => {
      expect(screen.getByText('Node A')).toBeInTheDocument();
    });

    // Toggle disabled
    fireEvent.click(screen.getByRole('switch', { name: 'Toggle Node A' }));
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/admin/settings/ai/entries/e1', { isEnabled: false });
    });

    // Reorder Node B up -> swaps priority 20 -> 10, Node A 10 -> 20
    fireEvent.click(screen.getByRole('button', { name: 'Move Node B up' }));
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/admin/settings/ai/entries/e2', { priority: 10 });
      expect(api.put).toHaveBeenCalledWith('/admin/settings/ai/entries/e1', { priority: 20 });
    });

    // Test single & test all & reset health
    fireEvent.click(screen.getByRole('button', { name: 'Test Node A' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/settings/ai/entries/e1/test');
    });

    fireEvent.click(screen.getByRole('button', { name: /Test All/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/settings/ai/test-all');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset health for Node A' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/settings/ai/entries/e1/reset-health');
    });

    // Delete Node A via modal
    fireEvent.click(screen.getByRole('button', { name: 'Delete Node A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Entry' }));
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/admin/settings/ai/entries/e1');
    });

    // Verify seed preset builder produces 9 valid rows matching PROVIDER_PRESETS
    const seedRows = buildDeploymentSeedEntries();
    expect(seedRows).toHaveLength(9);
    expect(seedRows.every((r) => r.isEnabled === false && r.apiKey === '')).toBe(true);
    expect(seedRows.map((r) => r.model)).toContain('nvidia/nemotron-3-ultra-550b-a55b:free');
    expect(seedRows.map((r) => r.model)).toContain('thinkingmachines/inkling-small:free');
    expect(seedRows.map((r) => r.model)).not.toContain('nvidia/Sonnet-ultra-550b-a55b:free');

    // Click Seed my deployment button (should create missing 8 rows since e1/e2 share qwen/qwen3.8-27b twice)
    (api.post as ReturnType<typeof vi.fn>).mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Seed my deployment/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(8);
    });
  });
});
