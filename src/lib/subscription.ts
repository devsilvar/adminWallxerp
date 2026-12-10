import type { Tone } from '@/pages/admin/shared/StatusPill';

export type PlanBadge = {
  tone: Tone;
  label: string;
};

const TIER_ALIASES: Record<string, string> = {
  scale_up: 'scale',
  scaleup: 'scale',
  free_trial: 'free',
  trial: 'free',
  // Billing-cycle words were written to subscription_tier by older approval
  // paths. Mirrors backend TIER_ALIASES in backend/src/config/subscription-plans.ts.
  monthly: 'starter',
  quarterly: 'business',
  annual: 'scale',
  yearly: 'scale',
};

/**
 * Normalizes a raw subscription tier string (including legacy billing-cycle aliases)
 * into a canonical tier identifier (`free`, `starter`, `business`, or `scale`).
 * @param raw - Raw tier value from user record
 */
export function canonicalTier(raw: string): string {
  const normalized = raw.toLowerCase().trim();
  return TIER_ALIASES[normalized] ?? normalized;
}

/**
 * Resolves the display badge label and tone for a user's subscription tier.
 * @param tier - Raw subscription tier string from the API
 */
export function getPlanBadge(tier?: string | null): PlanBadge {
  const canonical = canonicalTier(tier || 'free');
  if (canonical === 'scale') {
    return { tone: 'info', label: 'Scale-Up' };
  }
  if (canonical === 'business') {
    return { tone: 'success', label: 'Business' };
  }
  if (canonical === 'starter') {
    return { tone: 'info', label: 'Starter' };
  }
  return { tone: 'warning', label: 'Free Trial' };
}
