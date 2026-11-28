import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import {
  aiPoolService,
  type AdminAIPoolEntry,
  type CreateAIPoolEntryInput,
  type UpdateAIPoolEntryInput,
} from '@/services/ai-pool.service';
import type { AIModelSpec, AIProviderPreset } from '../AdminAISettings';

const inputClass =
  'h-8 w-full rounded border border-hairline-strong bg-panel px-2.5 font-mono text-xs text-ink placeholder:text-ink-subtle focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 focus:outline-none';

const fieldLabel =
  'mb-1 block text-[10px] font-semibold uppercase tracking-wider text-ink-muted';

function getSpecSlug(item: string | AIModelSpec): string {
  return typeof item === 'string' ? item : item.slug;
}

function getSpecLabel(item: string | AIModelSpec): string {
  if (typeof item === 'string') return item;
  return item.label || item.slug;
}

interface AIPoolEntryModalProps {
  isOpen: boolean;
  editingEntry: AdminAIPoolEntry | null;
  defaultPriority: number;
  presets: AIProviderPreset[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export default function AIPoolEntryModal({
  isOpen,
  editingEntry,
  defaultPriority,
  presets,
  onClose,
  onSaved,
}: AIPoolEntryModalProps) {
  const groqPreset = presets.find((p) => p.id === 'groq') || presets[0];

  const [label, setLabel] = useState('');
  const [accountLabel, setAccountLabel] = useState('');
  const [provider, setProvider] = useState(groqPreset?.provider || 'groq');
  const [baseUrl, setBaseUrl] = useState(groqPreset?.baseUrl || '');
  const [model, setModel] = useState(groqPreset?.defaultModel || '');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [priority, setPriority] = useState(String(defaultPriority));
  const [rpmLimit, setRpmLimit] = useState('');
  const [tpmLimit, setTpmLimit] = useState('');
  const [dailyRequestLimit, setDailyRequestLimit] = useState('');
  const [maxTokens, setMaxTokens] = useState('1024');
  const [temperature, setTemperature] = useState('0.3');
  const [isEnabled, setIsEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTestResult(null);
    setShowKey(false);
    setApiKey('');

    if (editingEntry) {
      setLabel(editingEntry.label || editingEntry.name);
      setAccountLabel(editingEntry.accountLabel || '');
      setProvider(editingEntry.provider);
      setBaseUrl(editingEntry.baseUrl);
      setModel(editingEntry.model);
      setPriority(String(editingEntry.priority));
      setRpmLimit(editingEntry.rpmLimit != null ? String(editingEntry.rpmLimit) : '');
      setTpmLimit(editingEntry.tpmLimit != null ? String(editingEntry.tpmLimit) : '');
      setDailyRequestLimit(
        editingEntry.dailyRequestLimit != null ? String(editingEntry.dailyRequestLimit) : ''
      );
      setMaxTokens(String(editingEntry.maxTokens ?? 1024));
      setTemperature(String(editingEntry.temperature ?? 0.3));
      setIsEnabled(editingEntry.isEnabled);
    } else {
      const preset = groqPreset;
      setLabel('');
      setAccountLabel('');
      setProvider(preset?.provider || 'groq');
      setBaseUrl(preset?.baseUrl || '');
      setModel(preset?.defaultModel || '');
      setPriority(String(defaultPriority));
      setRpmLimit('');
      setTpmLimit('');
      setDailyRequestLimit('');
      setMaxTokens(String(preset?.defaultTokens ?? 1024));
      setTemperature(String(preset?.defaultTemp ?? 0.3));
      setIsEnabled(true);
    }
  }, [isOpen, editingEntry, defaultPriority, groqPreset]);

  const activePreset =
    presets.find((p) => p.provider === provider) ||
    presets.find((p) => p.baseUrl === baseUrl) ||
    null;

  const parseOptionalPositiveInt = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const applyPreset = (preset: AIProviderPreset) => {
    setProvider(preset.provider);
    setBaseUrl(preset.baseUrl);
    setModel(preset.defaultModel);
    if (preset.defaultTokens) setMaxTokens(String(preset.defaultTokens));
    if (preset.defaultTemp !== undefined) setTemperature(String(preset.defaultTemp));
    if (!editingEntry && !label.trim()) {
      setLabel(`${preset.name} (${preset.defaultModel})`);
    }
    setTestResult(null);
  };

  const applySuggestedModel = (item: string | AIModelSpec) => {
    const slug = getSpecSlug(item);
    setModel(slug);
    if (typeof item !== 'string') {
      if (item.recommendedTokens) setMaxTokens(String(item.recommendedTokens));
      if (item.recommendedTemp !== undefined) setTemperature(String(item.recommendedTemp));
    }
    setTestResult(null);
  };

  const handleTest = async () => {
    if (!baseUrl.trim() || !model.trim()) {
      toast.error('Enter a base URL and model before testing');
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const trimmedKey = apiKey.trim();
      const result =
        editingEntry && !trimmedKey
          ? await aiPoolService.testEntry(editingEntry.id)
          : await aiPoolService.testAdHoc({
              baseUrl: baseUrl.trim(),
              model: model.trim(),
              ...(trimmedKey ? { apiKey: trimmedKey } : {}),
            });

      setTestResult({
        success: result.success,
        message: result.success
          ? `Connected in ${result.latencyMs}ms${result.reply ? ` — "${result.reply.slice(0, 60)}"` : ''}`
          : result.error || 'Connection failed',
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Connection test failed';
      setTestResult({ success: false, message: msg });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    const cleanProvider = provider.trim();
    const cleanBaseUrl = baseUrl.trim();
    const cleanModel = model.trim();
    const trimmedKey = apiKey.trim();

    if (!cleanLabel || !cleanProvider || !cleanBaseUrl || !cleanModel) {
      toast.error('Label, provider, base URL, and model are required');
      return;
    }
    if (trimmedKey && trimmedKey.length < 8) {
      toast.error('API key must be at least 8 characters when provided');
      return;
    }

    const parsedPriority = Number.parseInt(priority, 10);
    const parsedMaxTokens = Number.parseInt(maxTokens, 10);
    const parsedTemp = Number.parseFloat(temperature);

    setSaving(true);
    try {
      if (editingEntry) {
        const updatePayload: UpdateAIPoolEntryInput = {
          label: cleanLabel,
          accountLabel: accountLabel.trim() || null,
          provider: cleanProvider,
          baseUrl: cleanBaseUrl,
          model: cleanModel,
          priority: Number.isFinite(parsedPriority) && parsedPriority >= 1 ? parsedPriority : 100,
          rpmLimit: parseOptionalPositiveInt(rpmLimit),
          tpmLimit: parseOptionalPositiveInt(tpmLimit),
          dailyRequestLimit: parseOptionalPositiveInt(dailyRequestLimit),
          maxTokens: Number.isFinite(parsedMaxTokens) && parsedMaxTokens >= 50 ? parsedMaxTokens : 1024,
          temperature: Number.isFinite(parsedTemp) ? Math.max(0, Math.min(2, parsedTemp)) : 0.3,
          isEnabled,
        };
        if (trimmedKey) {
          updatePayload.apiKey = trimmedKey;
        }
        await aiPoolService.updateEntry(editingEntry.id, updatePayload);
        toast.success('Pool entry updated');
      } else {
        const createPayload: CreateAIPoolEntryInput = {
          label: cleanLabel,
          accountLabel: accountLabel.trim() || null,
          provider: cleanProvider,
          baseUrl: cleanBaseUrl,
          model: cleanModel,
          priority: Number.isFinite(parsedPriority) && parsedPriority >= 1 ? parsedPriority : defaultPriority,
          rpmLimit: parseOptionalPositiveInt(rpmLimit),
          tpmLimit: parseOptionalPositiveInt(tpmLimit),
          dailyRequestLimit: parseOptionalPositiveInt(dailyRequestLimit),
          maxTokens: Number.isFinite(parsedMaxTokens) && parsedMaxTokens >= 50 ? parsedMaxTokens : 1024,
          temperature: Number.isFinite(parsedTemp) ? Math.max(0, Math.min(2, parsedTemp)) : 0.3,
          isEnabled,
          ...(trimmedKey ? { apiKey: trimmedKey } : {}),
        };
        await aiPoolService.createEntry(createPayload);
        toast.success('Pool entry added');
      }
      await onSaved();
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to save pool entry';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingEntry ? `Edit Pool Entry` : 'Add AI Pool Entry'}
      subtitle={
        editingEntry
          ? 'Leave API key blank to keep the existing encrypted key.'
          : 'Configure a provider endpoint, model, key, and quota bounds.'
      }
      icon={<Bot className='h-4 w-4 text-primary-600' />}
      size='lg'
      footer={
        <div className='flex w-full flex-wrap items-center justify-between gap-2'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={handleTest}
            isLoading={testing}
          >
            <RefreshCw className='h-3.5 w-3.5' />
            Test Connection
          </Button>
          <div className='flex items-center gap-2'>
            <Button type='button' variant='secondary' size='sm' onClick={onClose}>
              Cancel
            </Button>
            <Button
              type='submit'
              form='ai-pool-entry-form'
              variant='primary'
              size='sm'
              isLoading={saving}
            >
              {editingEntry ? 'Save Changes' : 'Add Entry'}
            </Button>
          </div>
        </div>
      }
    >
      <form id='ai-pool-entry-form' onSubmit={handleSubmit} className='space-y-4'>
        <div>
          <span className={fieldLabel}>Provider Preset</span>
          <div className='flex flex-wrap gap-1.5'>
            {presets.map((preset) => {
              const selected = preset.provider === provider;
              return (
                <button
                  key={preset.id}
                  type='button'
                  onClick={() => applyPreset(preset)}
                  className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-primary-500 bg-primary-50 text-primary-700'
                      : 'border-hairline-strong bg-panel text-ink-muted hover:text-ink'
                  }`}
                >
                  {preset.name}
                  {preset.free ? ' · Free' : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
          <div>
            <label htmlFor='pool-entry-label' className={fieldLabel}>
              Entry Label
            </label>
            <input
              id='pool-entry-label'
              type='text'
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder='e.g. Groq Primary (Key #1)'
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor='pool-entry-account-label' className={fieldLabel}>
              Account Label (Optional)
            </label>
            <input
              id='pool-entry-account-label'
              type='text'
              value={accountLabel}
              onChange={(e) => setAccountLabel(e.target.value)}
              placeholder='e.g. groq-acct-1 (warns if shared)'
              className={inputClass}
            />
          </div>
        </div>

        <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
          <div>
            <label htmlFor='pool-entry-provider' className={fieldLabel}>
              Provider
            </label>
            <input
              id='pool-entry-provider'
              type='text'
              required
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder='groq'
              className={inputClass}
            />
          </div>
          <div className='sm:col-span-2'>
            <label htmlFor='pool-entry-base-url' className={fieldLabel}>
              Base URL
            </label>
            <input
              id='pool-entry-base-url'
              type='url'
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder='https://api.groq.com/openai/v1'
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor='pool-entry-model' className={fieldLabel}>
            Model Slug
          </label>
          <input
            id='pool-entry-model'
            type='text'
            required
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder='qwen/qwen3.8-27b'
            className={inputClass}
          />
          {activePreset && activePreset.suggestedModels.length > 0 && (
            <div className='mt-1.5 flex flex-wrap gap-1'>
              {activePreset.suggestedModels.map((item) => {
                const slug = getSpecSlug(item);
                const active = model === slug;
                return (
                  <button
                    key={slug}
                    type='button'
                    onClick={() => applySuggestedModel(item)}
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                      active
                        ? 'border-primary-500 bg-primary-50 text-primary-700'
                        : 'border-hairline bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {getSpecLabel(item)}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label htmlFor='pool-entry-api-key' className={fieldLabel}>
            API Key {editingEntry ? '(leave blank to keep existing)' : '(optional for Ollama)'}
          </label>
          <div className='relative'>
            <input
              id='pool-entry-api-key'
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                editingEntry?.maskedApiKey
                  ? `Stored: ${editingEntry.maskedApiKey} — leave blank to keep`
                  : 'Paste provider API key...'
              }
              autoComplete='off'
              className={`${inputClass} pr-8`}
            />
            <button
              type='button'
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className='absolute top-1.5 right-2 text-ink-muted hover:text-ink'
            >
              {showKey ? <EyeOff className='h-4 w-4' /> : <Eye className='h-4 w-4' />}
            </button>
          </div>
        </div>

        <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
          <div>
            <label htmlFor='pool-entry-priority' className={fieldLabel}>
              Priority (lower first)
            </label>
            <input
              id='pool-entry-priority'
              type='number'
              min={1}
              max={10000}
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor='pool-entry-rpm' className={fieldLabel}>
              RPM Limit
            </label>
            <input
              id='pool-entry-rpm'
              type='number'
              min={1}
              value={rpmLimit}
              onChange={(e) => setRpmLimit(e.target.value)}
              placeholder='Unlimited'
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor='pool-entry-tpm' className={fieldLabel}>
              TPM Limit
            </label>
            <input
              id='pool-entry-tpm'
              type='number'
              min={1}
              value={tpmLimit}
              onChange={(e) => setTpmLimit(e.target.value)}
              placeholder='Unlimited'
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor='pool-entry-daily' className={fieldLabel}>
              Daily Limit (TPD/RPD)
            </label>
            <input
              id='pool-entry-daily'
              type='number'
              min={1}
              value={dailyRequestLimit}
              onChange={(e) => setDailyRequestLimit(e.target.value)}
              placeholder='Unlimited'
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor='pool-entry-max-tokens' className={fieldLabel}>
              Max Tokens Cap
            </label>
            <input
              id='pool-entry-max-tokens'
              type='number'
              min={50}
              max={32768}
              value={maxTokens}
              onChange={(e) => setMaxTokens(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor='pool-entry-temp' className={fieldLabel}>
              Temperature
            </label>
            <input
              id='pool-entry-temp'
              type='number'
              min={0}
              max={2}
              step={0.1}
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <label className='flex items-center gap-2 text-xs text-ink'>
          <input
            type='checkbox'
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className='h-4 w-4 rounded border-hairline-strong text-primary-600'
          />
          Enable this entry for live AI routing
        </label>

        {testResult && (
          <div
            className={`flex items-start gap-2 rounded border px-3 py-2 text-xs ${
              testResult.success
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {testResult.success ? (
              <CheckCircle2 className='mt-0.5 h-4 w-4 shrink-0' />
            ) : (
              <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' />
            )}
            <span>{testResult.message}</span>
          </div>
        )}
      </form>
    </Modal>
  );
}
