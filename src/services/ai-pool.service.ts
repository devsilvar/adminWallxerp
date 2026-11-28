import api from '@/lib/axios.ts';

export type AIStrategy = 'least_load' | 'round_robin' | 'priority';

export type PoolEntryHealthStatus =
  | 'healthy'
  | 'cooling_down'
  | 'disabled'
  | 'decrypt_failed'
  | 'unconfigured';

export interface AiSettingsDTO {
  id: string;
  enabled: boolean;
  strategy: AIStrategy;
  maxReplyTokens: number;
  maxHistoryTurns: number;
  requestBudgetMs: number;
  perAttemptTimeoutMs: number;
  cooldownBaseSeconds: number;
  updatedAt: string;
  updatedBy: string | null;
}

export type AiSettingsPatch = Partial<
  Pick<
    AiSettingsDTO,
    | 'enabled'
    | 'strategy'
    | 'maxReplyTokens'
    | 'maxHistoryTurns'
    | 'requestBudgetMs'
    | 'perAttemptTimeoutMs'
    | 'cooldownBaseSeconds'
  >
>;

export interface AdminAIPoolEntry {
  id: string;
  label: string;
  name: string;
  accountLabel: string | null;
  provider: string;
  baseUrl: string;
  model: string;
  temperature: number;
  maxTokens: number;
  priority: number;
  isEnabled: boolean;
  hasApiKey: boolean;
  maskedApiKey: string;
  isLocalEndpoint: boolean;
  rpmLimit: number | null;
  tpmLimit: number | null;
  dailyRequestLimit: number | null;
  cooldownUntil: string | null;
  cooldownRemainingSeconds: number;
  consecutiveFailures: number;
  lastErrorCode: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  usageWindowStartedAt: string | null;
  requestsInWindow: number;
  tokensInWindow: number;
  todayStartedAt: string | null;
  requestsToday: number;
  lastServedAt: string | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  healthStatus: PoolEntryHealthStatus;
}

export interface PoolCapacitySnapshot {
  totalEntries: number;
  enabledEntries: number;
  healthyEntries: number;
  coolingDownEntries: number;
  unconfiguredEntries: number;
  totalRpmCapacity: number;
  usedRpmInWindow: number;
  totalDailyCapacity: number;
  usedRequestsToday: number;
}

export interface AIOverviewResponse {
  settings: AiSettingsDTO;
  entries: AdminAIPoolEntry[];
  capacitySnapshot: PoolCapacitySnapshot;
}

export interface CreateAIPoolEntryInput {
  label: string;
  accountLabel?: string | null;
  provider: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  priority?: number;
  isEnabled?: boolean;
  rpmLimit?: number | null;
  tpmLimit?: number | null;
  dailyRequestLimit?: number | null;
}

export type UpdateAIPoolEntryInput = Partial<CreateAIPoolEntryInput>;

export interface TestPoolEntryResult {
  id: string;
  label: string;
  provider: string;
  model: string;
  success: boolean;
  latencyMs: number;
  reply?: string;
  error?: string;
}

export interface TestAllEntriesResult {
  results: TestPoolEntryResult[];
  total: number;
  passed: number;
  failed: number;
}

export interface AdHocTestResult {
  success: boolean;
  latencyMs: number;
  reply?: string;
  error?: string;
}

export const aiPoolService = {
  async getOverview(): Promise<AIOverviewResponse> {
    const res = await api.get<{ success: boolean; data: AIOverviewResponse }>('/admin/settings/ai');
    return res.data.data;
  },

  async patchSettings(patch: AiSettingsPatch): Promise<AiSettingsDTO> {
    const res = await api.patch<{ success: boolean; data: AiSettingsDTO }>(
      '/admin/settings/ai',
      patch
    );
    return res.data.data;
  },

  async createEntry(input: CreateAIPoolEntryInput): Promise<AdminAIPoolEntry> {
    const res = await api.post<{ success: boolean; data: AdminAIPoolEntry }>(
      '/admin/settings/ai/entries',
      input
    );
    return res.data.data;
  },

  async updateEntry(id: string, input: UpdateAIPoolEntryInput): Promise<AdminAIPoolEntry> {
    const res = await api.put<{ success: boolean; data: AdminAIPoolEntry }>(
      `/admin/settings/ai/entries/${id}`,
      input
    );
    return res.data.data;
  },

  async deleteEntry(id: string): Promise<void> {
    await api.delete(`/admin/settings/ai/entries/${id}`);
  },

  async testEntry(id: string): Promise<TestPoolEntryResult> {
    const res = await api.post<{ success: boolean; data: TestPoolEntryResult }>(
      `/admin/settings/ai/entries/${id}/test`
    );
    return res.data.data;
  },

  async testAllEntries(): Promise<TestAllEntriesResult> {
    const res = await api.post<{ success: boolean; data: TestAllEntriesResult }>(
      '/admin/settings/ai/test-all'
    );
    return res.data.data;
  },

  async resetHealth(id: string): Promise<AdminAIPoolEntry> {
    const res = await api.post<{ success: boolean; data: AdminAIPoolEntry }>(
      `/admin/settings/ai/entries/${id}/reset-health`
    );
    return res.data.data;
  },

  async testAdHoc(payload: {
    baseUrl: string;
    apiKey?: string;
    model: string;
  }): Promise<AdHocTestResult> {
    const res = await api.post<{ success: boolean; data: AdHocTestResult }>(
      '/admin/settings/ai/test',
      payload
    );
    return res.data.data;
  },
};
