import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bot,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton.tsx';
import {
  aiPoolService,
  type AdminAIPoolEntry,
  type AIOverviewResponse,
  type AIStrategy,
  type AiSettingsDTO,
  type CreateAIPoolEntryInput,
  type PoolEntryHealthStatus,
} from '@/services/ai-pool.service';
import AIPoolEntryModal from './ai/AIPoolEntryModal';
import { formatStamp } from './shared/format';
import PageHeader from './shared/PageHeader';
import {
  HairlineCell,
  HairlineGrid,
  Panel,
  PanelEmpty,
  PanelHeader,
} from './shared/Panel';
import SegmentedControl from './shared/SegmentedControl';
import StatusPill, { type Tone } from './shared/StatusPill';

export interface AIModelSpec {
  slug: string;
  label?: string;
  badge?: string;
  description?: string;
  recommendedTokens?: number;
  recommendedTemp?: number;
  free?: boolean;
}

export interface AIProviderPreset {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  defaultModel: string;
  defaultTokens?: number;
  defaultTemp?: number;
  suggestedModels: (string | AIModelSpec)[];
  free?: boolean;
}

export const PROVIDER_PRESETS: AIProviderPreset[] = [
  {
    id: 'groq',
    name: 'Groq Cloud',
    provider: 'groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'qwen/qwen3.8-27b',
    defaultTokens: 1024,
    defaultTemp: 0.3,
    suggestedModels: ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile'],
    free: true,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    provider: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'z-ai/glm-5.2:free',
    defaultTokens: 2048,
    defaultTemp: 0.3,
    suggestedModels: [
      {
        slug: 'z-ai/glm-5.2:free',
        label: 'GLM 5.2',
        badge: 'FREE • 1M Context',
        description:
          'Z.ai frontier reasoning model with 1M context. Ideal for complex financial analysis, data diagnostics, and tax compliance calculations.',
        recommendedTokens: 2048,
        recommendedTemp: 0.3,
        free: true,
      },
      {
        slug: 'thinkingmachines/inkling-small:free',
        label: 'Inkling Small',
        badge: 'FREE • 276B MoE',
        description:
          'Thinking Machines Lab 276B MoE (12B active) multimodal model with 512K context. Built for fast agentic reasoning and tool execution.',
        recommendedTokens: 2048,
        recommendedTemp: 0.3,
        free: true,
      },
      {
        slug: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        label: 'Nemotron 3 Ultra 550B',
        badge: 'FREE • 550B MoE',
        description:
          'NVIDIA 550B MoE (55B active) Transformer-Mamba hybrid model with 1M context. Outstanding for multi-step financial logic and planning.',
        recommendedTokens: 2048,
        recommendedTemp: 0.2,
        free: true,
      },
      {
        slug: 'openrouter/free',
        label: 'OpenRouter Auto Free',
        badge: 'FREE • Auto-Router',
        description:
          'Dynamic meta-endpoint routing queries to the most responsive free models available on OpenRouter.',
        recommendedTokens: 1024,
        recommendedTemp: 0.3,
        free: true,
      },
      {
        slug: 'meta-llama/llama-3.3-70b-instruct:free',
        label: 'LLaMA 3.3 70B',
        badge: 'FREE',
        description: 'Meta 70B instruct model. Fast, dependable standard dialogue.',
        recommendedTokens: 1024,
        recommendedTemp: 0.3,
        free: true,
      },
      {
        slug: 'deepseek/deepseek-r1:free',
        label: 'DeepSeek R1',
        badge: 'FREE • Reasoning',
        description: 'DeepSeek open reasoning model with built-in chain of thought.',
        recommendedTokens: 2048,
        recommendedTemp: 0.2,
        free: true,
      },
    ],
    free: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    provider: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'],
    free: true,
  },
  {
    id: 'openai',
    name: 'OpenAI (ChatGPT)',
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'o3-mini'],
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    provider: 'xai',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-2',
    suggestedModels: ['grok-2', 'grok-beta'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    provider: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'custom',
    name: 'Custom / Ollama',
    provider: 'custom',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3:latest',
    suggestedModels: ['llama3:latest', 'mistral', 'qwen2.5:14b'],
  },
];

const STRATEGY_OPTIONS: ReadonlyArray<{ value: AIStrategy; label: string }> = [
  { value: 'least_load', label: 'Least Load' },
  { value: 'round_robin', label: 'Round Robin' },
  { value: 'priority', label: 'Priority' },
];

const HEALTH_STATUS_META: Record<PoolEntryHealthStatus, { tone: Tone; label: string }> = {
  healthy: { tone: 'success', label: 'Healthy' },
  cooling_down: { tone: 'warning', label: 'Cooling Down' },
  disabled: { tone: 'neutral', label: 'Disabled' },
  decrypt_failed: { tone: 'danger', label: 'Decrypt Failed' },
  unconfigured: { tone: 'warning', label: 'Needs Key' },
};

const inputClass =
  'h-8 w-full rounded border border-hairline-strong bg-panel px-2.5 font-mono text-xs text-ink placeholder:text-ink-subtle focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 focus:outline-none';

const fieldLabel = 'mb-1 block text-[10px] font-semibold uppercase tracking-wider text-ink-muted';

function getPresetModelSlug(item: string | AIModelSpec): string {
  return typeof item === 'string' ? item : item.slug;
}

export function buildDeploymentSeedEntries(): CreateAIPoolEntryInput[] {
  const groq = PROVIDER_PRESETS.find((p) => p.id === 'groq')!;
  const openrouter = PROVIDER_PRESETS.find((p) => p.id === 'openrouter')!;
  const gemini = PROVIDER_PRESETS.find((p) => p.id === 'gemini')!;

  const groqTpmMap: Record<string, number> = {
    'qwen/qwen3.8-27b': 6000,
    'openai/gpt-oss-120b': 8000,
    'llama-3.3-70b-versatile': 12000,
  };

  const groqRows: CreateAIPoolEntryInput[] = groq.suggestedModels.slice(0, 3).map((item, idx) => {
    const model = getPresetModelSlug(item);
    return {
      label: `Groq — ${model}`,
      provider: groq.provider,
      baseUrl: groq.baseUrl,
      apiKey: '',
      model,
      temperature: groq.defaultTemp ?? 0.3,
      maxTokens: groq.defaultTokens ?? 1024,
      priority: (idx + 1) * 10,
      isEnabled: false,
      rpmLimit: 30,
      tpmLimit: groqTpmMap[model] ?? 6000,
      dailyRequestLimit: 1000,
    };
  });

  const openrouterRows: CreateAIPoolEntryInput[] = openrouter.suggestedModels
    .slice(0, 4)
    .map((item, idx) => {
      const spec = typeof item === 'string' ? { slug: item } : item;
      return {
        label: `OpenRouter — ${spec.label || spec.slug}`,
        provider: openrouter.provider,
        baseUrl: openrouter.baseUrl,
        apiKey: '',
        model: spec.slug,
        temperature: spec.recommendedTemp ?? openrouter.defaultTemp ?? 0.3,
        maxTokens: spec.recommendedTokens ?? openrouter.defaultTokens ?? 2048,
        priority: 40 + idx * 10,
        isEnabled: false,
        rpmLimit: 20,
        tpmLimit: null,
        dailyRequestLimit: 50,
      };
    });

  const geminiRows: CreateAIPoolEntryInput[] = gemini.suggestedModels
    .slice(0, 2)
    .map((item, idx) => {
      const model = getPresetModelSlug(item);
      return {
        label: `Gemini — ${model}`,
        provider: gemini.provider,
        baseUrl: gemini.baseUrl,
        apiKey: '',
        model,
        temperature: 0.3,
        maxTokens: 1024,
        priority: 80 + idx * 10,
        isEnabled: false,
        rpmLimit: 15,
        tpmLimit: null,
        dailyRequestLimit: 1500,
      };
    });

  return [...groqRows, ...openrouterRows, ...geminiRows];
}

export default function AdminAISettings() {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AIOverviewResponse | null>(null);
  const [settingsForm, setSettingsForm] = useState({
    maxReplyTokens: '450',
    maxHistoryTurns: '3',
    requestBudgetMs: '12000',
    perAttemptTimeoutMs: '6000',
    cooldownBaseSeconds: '60',
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingAll, setTestingAll] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<AdminAIPoolEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<AdminAIPoolEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const syncSettingsForm = useCallback((settings: AiSettingsDTO) => {
    setSettingsForm({
      maxReplyTokens: String(settings.maxReplyTokens),
      maxHistoryTurns: String(settings.maxHistoryTurns),
      requestBudgetMs: String(settings.requestBudgetMs),
      perAttemptTimeoutMs: String(settings.perAttemptTimeoutMs),
      cooldownBaseSeconds: String(settings.cooldownBaseSeconds),
    });
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const data = await aiPoolService.getOverview();
      setOverview(data);
      syncSettingsForm(data.settings);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load AI pool overview');
    } finally {
      setLoading(false);
    }
  }, [syncSettingsForm]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const entries = overview?.entries ?? [];
  const settings = overview?.settings ?? null;
  const capacity = overview?.capacitySnapshot ?? null;

  const sharedAccountWarnings = useMemo(() => {
    const groups = new Map<string, { display: string; count: number }>();
    for (const entry of entries) {
      if (!entry.isEnabled) continue;
      const raw = entry.accountLabel?.trim();
      if (!raw) continue;
      const key = raw.toLowerCase();
      const prev = groups.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        groups.set(key, { display: raw, count: 1 });
      }
    }
    return Array.from(groups.values()).filter((g) => g.count >= 2);
  }, [entries]);

  const seedCandidates = useMemo(() => {
    const existingKeys = new Set(entries.map((e) => `${e.provider}::${e.model}`));
    return buildDeploymentSeedEntries().filter(
      (candidate) => !existingKeys.has(`${candidate.provider}::${candidate.model}`)
    );
  }, [entries]);

  const handleToggleMasterKillSwitch = async () => {
    if (!settings) return;
    setSavingSettings(true);
    try {
      const updated = await aiPoolService.patchSettings({ enabled: !settings.enabled });
      setOverview((prev) => (prev ? { ...prev, settings: updated } : prev));
      toast.success(updated.enabled ? 'AI Assistant enabled' : 'AI Assistant kill switch activated');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update kill switch');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleStrategyChange = async (strategy: AIStrategy) => {
    if (!settings || settings.strategy === strategy) return;
    setSavingSettings(true);
    try {
      const updated = await aiPoolService.patchSettings({ strategy });
      setOverview((prev) => (prev ? { ...prev, settings: updated } : prev));
      toast.success(`Routing strategy set to ${strategy}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update routing strategy');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveRuntimeSettings = async () => {
    setSavingSettings(true);
    try {
      const updated = await aiPoolService.patchSettings({
        maxReplyTokens: Number.parseInt(settingsForm.maxReplyTokens, 10) || 450,
        maxHistoryTurns: Math.max(0, Number.parseInt(settingsForm.maxHistoryTurns, 10) || 0),
        requestBudgetMs: Number.parseInt(settingsForm.requestBudgetMs, 10) || 12000,
        perAttemptTimeoutMs: Number.parseInt(settingsForm.perAttemptTimeoutMs, 10) || 6000,
        cooldownBaseSeconds: Number.parseInt(settingsForm.cooldownBaseSeconds, 10) || 60,
      });
      setOverview((prev) => (prev ? { ...prev, settings: updated } : prev));
      syncSettingsForm(updated);
      toast.success('Runtime settings saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save runtime settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleEntryEnabled = async (entry: AdminAIPoolEntry) => {
    setBusyRowId(entry.id);
    try {
      await aiPoolService.updateEntry(entry.id, { isEnabled: !entry.isEnabled });
      await loadOverview();
      toast.success(`${entry.label} ${entry.isEnabled ? 'disabled' : 'enabled'}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to toggle entry');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleMovePriority = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= entries.length) return;
    const current = entries[index];
    const neighbor = entries[targetIndex];
    let nextCurrentPriority = neighbor.priority;
    let nextNeighborPriority = current.priority;

    if (current.priority === neighbor.priority) {
      if (direction === -1) {
        nextCurrentPriority = Math.max(1, current.priority - 5);
        nextNeighborPriority = current.priority + 5;
      } else {
        nextCurrentPriority = current.priority + 5;
        nextNeighborPriority = Math.max(1, neighbor.priority - 5);
      }
    }

    setBusyRowId(current.id);
    try {
      await Promise.all([
        aiPoolService.updateEntry(current.id, { priority: nextCurrentPriority }),
        aiPoolService.updateEntry(neighbor.id, { priority: nextNeighborPriority }),
      ]);
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to reorder entry');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleTestEntry = async (entry: AdminAIPoolEntry) => {
    setBusyRowId(entry.id);
    try {
      const result = await aiPoolService.testEntry(entry.id);
      await loadOverview();
      if (result.success) {
        toast.success(`${entry.label} connected (${result.latencyMs}ms)`);
      } else {
        toast.error(`${entry.label} failed: ${result.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Test request failed');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleResetHealth = async (entry: AdminAIPoolEntry) => {
    setBusyRowId(entry.id);
    try {
      await aiPoolService.resetHealth(entry.id);
      await loadOverview();
      toast.success(`Health reset for ${entry.label}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to reset entry health');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleTestAll = async () => {
    setTestingAll(true);
    try {
      const summary = await aiPoolService.testAllEntries();
      await loadOverview();
      if (summary.failed === 0) {
        toast.success(`All ${summary.passed} enabled entries passed`);
      } else {
        toast.error(`${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to test enabled pool');
    } finally {
      setTestingAll(false);
    }
  };

  const handleSeedDeployment = async () => {
    if (seedCandidates.length === 0) return;
    setSeeding(true);
    try {
      for (const entry of seedCandidates) {
        await aiPoolService.createEntry(entry);
      }
      await loadOverview();
      toast.success(
        `Seeded ${seedCandidates.length} preset entries (disabled — add API keys to enable)`
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to seed deployment presets');
    } finally {
      setSeeding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    setDeleting(true);
    try {
      await aiPoolService.deleteEntry(deletingEntry.id);
      toast.success(`Deleted ${deletingEntry.label}`);
      setDeletingEntry(null);
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete entry');
    } finally {
      setDeleting(false);
    }
  };

  const nextPriority = useMemo(() => {
    if (entries.length === 0) return 10;
    return Math.max(...entries.map((e) => e.priority)) + 10;
  }, [entries]);

  if (loading) {
    return (
      <div className='space-y-6'>
        <Skeleton height={36} width={280} />
        <Skeleton height={120} />
        <Skeleton height={280} />
      </div>
    );
  }

  return (
    <div className='space-y-6'>
      <PageHeader
        title='AI Provider Pool & Routing'
        hint='Manage multi-provider AI capacity, rate-limit rotation, health cooldowns, and the global kill switch.'
        actions={
          <>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={handleSeedDeployment}
              isLoading={seeding}
              disabled={seedCandidates.length === 0}
              title={
                seedCandidates.length === 0
                  ? 'All 9 preset rows are already in your pool'
                  : 'Create disabled preset rows for Groq, OpenRouter, and Gemini'
              }
            >
              <Sparkles className='h-3.5 w-3.5' />
              Seed my deployment
            </Button>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={handleTestAll}
              isLoading={testingAll}
              disabled={!capacity || capacity.enabledEntries === 0}
            >
              <RefreshCw className='h-3.5 w-3.5' />
              Test All
            </Button>
            <Button
              type='button'
              variant='primary'
              size='sm'
              onClick={() => {
                setEditingEntry(null);
                setModalOpen(true);
              }}
            >
              <Plus className='h-3.5 w-3.5' />
              Add Entry
            </Button>
          </>
        }
      />

      {capacity && (
        <Panel>
          <HairlineGrid columns={4}>
            <HairlineCell>
              <p className='text-[11px] font-medium text-ink-muted'>Pool Entries</p>
              <p className='mt-1 font-mono text-xl font-semibold text-ink'>
                {capacity.enabledEntries} / {capacity.totalEntries}
              </p>
              <p className='mt-0.5 text-[11px] text-ink-subtle'>
                {capacity.unconfiguredEntries} needing key
              </p>
            </HairlineCell>
            <HairlineCell>
              <p className='text-[11px] font-medium text-ink-muted'>Healthy Nodes</p>
              <p className='mt-1 font-mono text-xl font-semibold text-ink'>
                {capacity.healthyEntries}
              </p>
              <p className='mt-0.5 text-[11px] text-ink-subtle'>
                {capacity.coolingDownEntries} cooling down
              </p>
            </HairlineCell>
            <HairlineCell>
              <p className='text-[11px] font-medium text-ink-muted'>Window RPM</p>
              <p className='mt-1 font-mono text-xl font-semibold text-ink'>
                {capacity.usedRpmInWindow} / {capacity.totalRpmCapacity || '∞'}
              </p>
              <p className='mt-0.5 text-[11px] text-ink-subtle'>Current 60s rolling load</p>
            </HairlineCell>
            <HairlineCell>
              <p className='text-[11px] font-medium text-ink-muted'>Requests Today</p>
              <p className='mt-1 font-mono text-xl font-semibold text-ink'>
                {capacity.usedRequestsToday} / {capacity.totalDailyCapacity || '∞'}
              </p>
              <p className='mt-0.5 text-[11px] text-ink-subtle'>UTC daily pool usage</p>
            </HairlineCell>
          </HairlineGrid>
        </Panel>
      )}

      {settings && (
        <Panel>
          <PanelHeader
            title='Global Kill Switch & Routing Policy'
            hint='Disabling the AI Assistant immediately returns 503 AI_DISABLED without touching external providers or cache.'
            actions={
              <button
                type='button'
                role='switch'
                aria-checked={settings.enabled}
                aria-label='Global AI Assistant Enabled'
                disabled={savingSettings}
                onClick={handleToggleMasterKillSwitch}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  settings.enabled
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-rose-300 bg-rose-50 text-rose-800'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    settings.enabled ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                />
                {settings.enabled ? 'AI Assistant Live' : 'Kill Switch Engaged (503)'}
              </button>
            }
          />
          <div className='space-y-4 p-4'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <SegmentedControl
                label='Routing Strategy'
                options={STRATEGY_OPTIONS}
                value={settings.strategy}
                onChange={handleStrategyChange}
              />
              {settings.updatedAt && (
                <span className='text-[11px] text-ink-subtle'>
                  Updated {formatStamp(settings.updatedAt)}
                </span>
              )}
            </div>

            <div className='grid grid-cols-2 gap-3 sm:grid-cols-5'>
              <div>
                <label htmlFor='ai-setting-max-reply-tokens' className={fieldLabel}>
                  Max Reply Tokens
                </label>
                <input
                  id='ai-setting-max-reply-tokens'
                  type='number'
                  min={50}
                  max={4096}
                  value={settingsForm.maxReplyTokens}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, maxReplyTokens: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor='ai-setting-max-history' className={fieldLabel}>
                  History Turns
                </label>
                <input
                  id='ai-setting-max-history'
                  type='number'
                  min={0}
                  max={20}
                  value={settingsForm.maxHistoryTurns}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, maxHistoryTurns: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor='ai-setting-budget-ms' className={fieldLabel}>
                  Request Budget (ms)
                </label>
                <input
                  id='ai-setting-budget-ms'
                  type='number'
                  min={1000}
                  max={60000}
                  value={settingsForm.requestBudgetMs}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, requestBudgetMs: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor='ai-setting-attempt-timeout-ms' className={fieldLabel}>
                  Attempt Timeout (ms)
                </label>
                <input
                  id='ai-setting-attempt-timeout-ms'
                  type='number'
                  min={1000}
                  max={45000}
                  value={settingsForm.perAttemptTimeoutMs}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, perAttemptTimeoutMs: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor='ai-setting-cooldown-sec' className={fieldLabel}>
                  Cooldown Base (s)
                </label>
                <input
                  id='ai-setting-cooldown-sec'
                  type='number'
                  min={5}
                  max={3600}
                  value={settingsForm.cooldownBaseSeconds}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, cooldownBaseSeconds: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div className='flex justify-end'>
              <Button
                type='button'
                variant='secondary'
                size='sm'
                onClick={handleSaveRuntimeSettings}
                isLoading={savingSettings}
              >
                Save Runtime Settings
              </Button>
            </div>
          </div>
        </Panel>
      )}

      {sharedAccountWarnings.length > 0 && (
        <div
          role='alert'
          className='flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900'
        >
          <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0 text-amber-600' />
          <div>
            <p className='font-semibold'>Shared account label detected across enabled entries</p>
            <p className='mt-0.5 text-amber-800'>
              {sharedAccountWarnings
                .map((g) => `"${g.display}" (${g.count} enabled entries)`)
                .join(', ')}{' '}
              share an upstream account label and may contend for account-level RPM/TPD quotas.
            </p>
          </div>
        </div>
      )}

      <Panel>
        <PanelHeader
          title='Provider Pool'
          hint='Entries execute according to strategy and skip nodes that are disabled, in cooldown, or over RPM/daily quota.'
        />

        {entries.length === 0 ? (
          <PanelEmpty
            icon={Bot}
            title='No AI pool entries configured'
            hint='Click "Seed my deployment" for preset models or "Add Entry" to register your first provider.'
          />
        ) : (
          <div className='overflow-x-auto'>
            <table className='w-full text-left text-xs'>
              <thead className='border-b border-hairline bg-surface/60 text-[10px] font-semibold uppercase tracking-wider text-ink-muted'>
                <tr>
                  <th className='px-3 py-2.5'>Order</th>
                  <th className='px-3 py-2.5'>Entry & Model</th>
                  <th className='px-3 py-2.5'>Key / Account</th>
                  <th className='px-3 py-2.5'>Health</th>
                  <th className='px-3 py-2.5'>Usage / Limits</th>
                  <th className='px-3 py-2.5'>Last Error</th>
                  <th className='px-3 py-2.5 text-right'>Actions</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-hairline'>
                {entries.map((entry, idx) => {
                  const healthMeta = HEALTH_STATUS_META[entry.healthStatus];
                  const rowBusy = busyRowId === entry.id;
                  return (
                    <tr key={entry.id} className='align-top hover:bg-surface/40'>
                      <td className='px-3 py-3 whitespace-nowrap'>
                        <div className='flex items-center gap-1'>
                          <span className='w-7 font-mono text-xs font-semibold text-ink'>
                            {entry.priority}
                          </span>
                          <button
                            type='button'
                            onClick={() => handleMovePriority(idx, -1)}
                            disabled={idx === 0 || rowBusy}
                            aria-label={`Move ${entry.label} up`}
                            className='rounded p-1 text-ink-muted hover:bg-surface hover:text-ink disabled:opacity-30'
                          >
                            <ArrowUp className='h-3.5 w-3.5' />
                          </button>
                          <button
                            type='button'
                            onClick={() => handleMovePriority(idx, 1)}
                            disabled={idx === entries.length - 1 || rowBusy}
                            aria-label={`Move ${entry.label} down`}
                            className='rounded p-1 text-ink-muted hover:bg-surface hover:text-ink disabled:opacity-30'
                          >
                            <ArrowDown className='h-3.5 w-3.5' />
                          </button>
                        </div>
                      </td>
                      <td className='px-3 py-3'>
                        <div className='flex items-center gap-2'>
                          <button
                            type='button'
                            role='switch'
                            aria-checked={entry.isEnabled}
                            aria-label={`Toggle ${entry.label}`}
                            disabled={rowBusy}
                            onClick={() => handleToggleEntryEnabled(entry)}
                            className={`inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                              entry.isEnabled ? 'bg-primary-600' : 'bg-gray-300'
                            }`}
                          >
                            <span
                              className={`h-3 w-3 rounded-full bg-white transition-transform ${
                                entry.isEnabled ? 'translate-x-3' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <span className='font-semibold text-ink'>{entry.label}</span>
                        </div>
                        <p className='mt-0.5 font-mono text-[11px] text-ink-muted'>
                          {entry.provider} · {entry.model}
                        </p>
                      </td>
                      <td className='px-3 py-3'>
                        <div className='font-mono text-[11px] text-ink-muted'>
                          {entry.maskedApiKey || (entry.isLocalEndpoint ? 'Local endpoint' : 'No key')}
                        </div>
                        {entry.accountLabel && (
                          <span className='mt-1 inline-block rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted'>
                            {entry.accountLabel}
                          </span>
                        )}
                      </td>
                      <td className='px-3 py-3 whitespace-nowrap'>
                        <StatusPill tone={healthMeta.tone}>
                          {entry.healthStatus === 'cooling_down'
                            ? `Cooling (${entry.cooldownRemainingSeconds}s)`
                            : healthMeta.label}
                        </StatusPill>
                        {entry.consecutiveFailures > 0 && (
                          <p className='mt-1 text-[10px] text-ink-subtle'>
                            Failures: {entry.consecutiveFailures}
                          </p>
                        )}
                      </td>
                      <td className='px-3 py-3 font-mono text-[11px] text-ink-muted whitespace-nowrap'>
                        <div>
                          RPM: {entry.requestsInWindow} / {entry.rpmLimit ?? '∞'}
                        </div>
                        <div>
                          TPM: {entry.tokensInWindow} / {entry.tpmLimit ?? '∞'}
                        </div>
                        <div>
                          Day: {entry.requestsToday} / {entry.dailyRequestLimit ?? '∞'}
                        </div>
                      </td>
                      <td className='max-w-[220px] px-3 py-3 text-[11px] text-ink-muted'>
                        {entry.lastErrorCode || entry.lastErrorMessage ? (
                          <div>
                            {entry.lastErrorCode && (
                              <span className='font-mono font-semibold text-rose-700'>
                                {entry.lastErrorCode}:{' '}
                              </span>
                            )}
                            <span className='break-words'>{entry.lastErrorMessage}</span>
                          </div>
                        ) : (
                          <span className='text-ink-subtle'>—</span>
                        )}
                      </td>
                      <td className='px-3 py-3 text-right whitespace-nowrap'>
                        <div className='inline-flex items-center gap-1'>
                          <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            onClick={() => handleTestEntry(entry)}
                            disabled={rowBusy}
                            aria-label={`Test ${entry.label}`}
                            title='Test entry'
                          >
                            <Play className='h-3.5 w-3.5' />
                          </Button>
                          <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            onClick={() => handleResetHealth(entry)}
                            disabled={rowBusy}
                            aria-label={`Reset health for ${entry.label}`}
                            title='Reset health & cooldown'
                          >
                            <RotateCcw className='h-3.5 w-3.5' />
                          </Button>
                          <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            onClick={() => {
                              setEditingEntry(entry);
                              setModalOpen(true);
                            }}
                            disabled={rowBusy}
                            aria-label={`Edit ${entry.label}`}
                            title='Edit entry'
                          >
                            <Pencil className='h-3.5 w-3.5' />
                          </Button>
                          <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            onClick={() => setDeletingEntry(entry)}
                            disabled={rowBusy}
                            aria-label={`Delete ${entry.label}`}
                            title='Delete entry'
                          >
                            <Trash2 className='h-3.5 w-3.5 text-rose-600' />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <AIPoolEntryModal
        isOpen={modalOpen}
        editingEntry={editingEntry}
        defaultPriority={nextPriority}
        presets={PROVIDER_PRESETS}
        onClose={() => {
          setModalOpen(false);
          setEditingEntry(null);
        }}
        onSaved={loadOverview}
      />

      <Modal
        isOpen={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        title='Delete AI Pool Entry'
        subtitle='This removes the provider configuration permanently from the routing pool.'
        size='sm'
        footer={
          <div className='flex w-full justify-end gap-2'>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={() => setDeletingEntry(null)}
            >
              Cancel
            </Button>
            <Button
              type='button'
              variant='danger'
              size='sm'
              isLoading={deleting}
              onClick={handleConfirmDelete}
            >
              Delete Entry
            </Button>
          </div>
        }
      >
        <p className='text-sm text-ink-muted'>
          Are you sure you want to delete{' '}
          <span className='font-semibold text-ink'>{deletingEntry?.label}</span> (
          <span className='font-mono text-xs'>{deletingEntry?.model}</span>)?
        </p>
      </Modal>
    </div>
  );
}
