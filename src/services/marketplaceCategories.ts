import api from '@/lib/axios.ts';
import type {
  AdminMarketplaceCategory,
  AttributeDefinition,
  AttributeFieldType,
  CreateMarketplaceAttributePayload,
  CreateMarketplaceCategoryPayload,
  MarketplaceAttributeItem,
  UpdateMarketplaceAttributePayload,
  UpdateMarketplaceCategoryPayload,
} from '@/types/index.ts';

const ATTR_KEY_REGEX = /^[a-z][a-zA-Z0-9_]*$/;
const FORBIDDEN_ATTR_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type AttributeDraftRow = {
  localId: string;
  key: string;
  label: string;
  type: AttributeFieldType;
  required: boolean;
  integer: boolean;
  minRaw: string;
  maxRaw: string;
  maxLengthRaw: string;
  optionsRaw: string;
  placeholder: string;
  defaultValueRaw: string;
  filterable: boolean;
};

export function suggestAttributeKey(label: string): string {
  const words = label
    .trim()
    .replace(/[^a-zA-Z0-9\s_]+/g, ' ')
    .split(/[\s_]+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  const [first, ...rest] = words;
  const base =
    first.toLowerCase() +
    rest
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join('');
  const safe = base.replace(/^[^a-z]+/, '');
  return safe.slice(0, 40);
}

export function createEmptyAttributeDraft(
  localId = 'spec-draft',
): AttributeDraftRow {
  return {
    localId,
    key: '',
    label: '',
    type: 'text',
    required: false,
    integer: false,
    minRaw: '',
    maxRaw: '',
    maxLengthRaw: '',
    optionsRaw: '',
    placeholder: '',
    defaultValueRaw: '',
    filterable: false,
  };
}

export function attributeItemToDraftRow(
  item: MarketplaceAttributeItem,
): AttributeDraftRow {
  return {
    localId: item.id,
    key: item.key,
    label: item.label,
    type: item.type,
    required: item.required,
    integer: Boolean(item.integer),
    minRaw: item.min !== null && item.min !== undefined ? String(item.min) : '',
    maxRaw: item.max !== null && item.max !== undefined ? String(item.max) : '',
    maxLengthRaw:
      item.maxLength !== null && item.maxLength !== undefined
        ? String(item.maxLength)
        : '',
    optionsRaw: Array.isArray(item.options) ? item.options.join(', ') : '',
    placeholder: item.placeholder ?? '',
    defaultValueRaw:
      item.defaultValue !== null && item.defaultValue !== undefined
        ? String(item.defaultValue)
        : '',
    filterable: item.filterable,
  };
}

function parseOptionalNumber(
  raw: string,
  fieldLabel: string,
): { value?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { error: `${fieldLabel} must be a valid finite number` };
  }
  return { value: parsed };
}

/**
 * Validates and serializes a specification draft row into canonical schema fields.
 */
export function validateAttributeDraft(row: AttributeDraftRow): {
  definition?: Omit<AttributeDefinition, 'sortOrder'>;
  error?: string;
} {
  const key = row.key.trim();
  const label = row.label.trim();

  if (!key || !ATTR_KEY_REGEX.test(key) || FORBIDDEN_ATTR_KEYS.has(key)) {
    return {
      error:
        'Field key must start with a lowercase letter and contain only letters, digits, or underscores',
    };
  }
  if (!label) {
    return { error: 'Display label is required' };
  }

  const def: Omit<AttributeDefinition, 'sortOrder'> = {
    key,
    label,
    type: row.type,
    required: row.required,
    filterable: row.filterable,
    ...(row.placeholder.trim() ? { placeholder: row.placeholder.trim() } : {}),
  };

  if (row.type === 'text') {
    const parsedLen = parseOptionalNumber(row.maxLengthRaw, `${label} max length`);
    if (parsedLen.error) return { error: parsedLen.error };
    if (parsedLen.value !== undefined) {
      if (
        !Number.isInteger(parsedLen.value) ||
        parsedLen.value < 1 ||
        parsedLen.value > 1000
      ) {
        return { error: `${label}: max length must be an integer between 1 and 1000` };
      }
      def.maxLength = parsedLen.value;
    }
    const trimmedDefault = row.defaultValueRaw.trim();
    if (row.defaultValueRaw.length > 0 && row.required && trimmedDefault.length === 0) {
      return { error: `${label}: default value cannot be whitespace when required` };
    }
    if (trimmedDefault) {
      const effectiveMax = def.maxLength ?? 100;
      if (trimmedDefault.length > effectiveMax) {
        return {
          error: `${label}: default value cannot exceed ${effectiveMax} characters`,
        };
      }
      def.defaultValue = trimmedDefault;
    }
  } else if (row.type === 'number') {
    def.integer = row.integer;
    const minRes = parseOptionalNumber(row.minRaw, `${label} min`);
    if (minRes.error) return { error: minRes.error };
    const maxRes = parseOptionalNumber(row.maxRaw, `${label} max`);
    if (maxRes.error) return { error: maxRes.error };
    if (
      minRes.value !== undefined &&
      maxRes.value !== undefined &&
      minRes.value > maxRes.value
    ) {
      return { error: `${label}: minimum value cannot exceed maximum value` };
    }
    if (minRes.value !== undefined) def.min = minRes.value;
    if (maxRes.value !== undefined) def.max = maxRes.value;

    const defaultNumRes = parseOptionalNumber(
      row.defaultValueRaw,
      `${label} default value`,
    );
    if (defaultNumRes.error) return { error: defaultNumRes.error };
    if (defaultNumRes.value !== undefined) {
      if (def.integer && !Number.isInteger(defaultNumRes.value)) {
        return { error: `${label}: default value must be a whole number` };
      }
      if (def.min !== undefined && defaultNumRes.value < def.min) {
        return { error: `${label}: default value cannot be less than ${def.min}` };
      }
      if (def.max !== undefined && defaultNumRes.value > def.max) {
        return { error: `${label}: default value cannot exceed ${def.max}` };
      }
      def.defaultValue = defaultNumRes.value;
    }
  } else if (row.type === 'select') {
    const options = Array.from(
      new Set(
        row.optionsRaw
          .split(',')
          .map((opt) => opt.trim())
          .filter(Boolean),
      ),
    );
    if (options.length < 2 || options.length > 30) {
      return {
        error: `${label}: select fields require between 2 and 30 unique options`,
      };
    }
    if (options.some((opt) => opt.length > 50)) {
      return { error: `${label}: select options cannot exceed 50 characters` };
    }
    def.options = options;
    if (row.defaultValueRaw.trim()) {
      const defaultOpt = row.defaultValueRaw.trim();
      if (!options.includes(defaultOpt)) {
        return {
          error: `${label}: default value "${defaultOpt}" must match one of the options`,
        };
      }
      def.defaultValue = defaultOpt;
    }
  } else if (row.type === 'boolean') {
    if (row.defaultValueRaw === 'true') def.defaultValue = true;
    else if (row.defaultValueRaw === 'false') def.defaultValue = false;
  }

  return { definition: def };
}

export const FALLBACK_MARKETPLACE_CATEGORIES: Array<{
  slug: string;
  label: string;
}> = [
  { slug: 'fashion', label: 'Fashion & Apparel' },
  { slug: 'bags', label: 'Bags & Luggage' },
  { slug: 'electronics', label: 'Electronics & Gadgets' },
  { slug: 'furniture', label: 'Home & Furniture' },
  { slug: 'food', label: 'Food & Groceries' },
  { slug: 'books', label: 'Books & Stationery' },
  { slug: 'services', label: 'Professional Services' },
  { slug: 'other', label: 'Other Products' },
];

/**
 * Resolves a human-readable label for a category slug with fallback to the
 * seeded category names or raw slug.
 */
export function resolveCategoryLabel(
  slug: string,
  categories?: AdminMarketplaceCategory[],
): string {
  const fromAdmin = categories?.find((c) => c.slug === slug)?.label;
  if (fromAdmin) return fromAdmin;
  const fromFallback = FALLBACK_MARKETPLACE_CATEGORIES.find(
    (c) => c.slug === slug,
  )?.label;
  return fromFallback || slug;
}

/**
 * Fetches all admin-managed marketplace categories (active and inactive) with
 * compiled specifications and attachment metadata.
 */
export async function listAdminMarketplaceCategories(): Promise<
  AdminMarketplaceCategory[]
> {
  const { data } = await api.get<{
    success?: boolean;
    data?: AdminMarketplaceCategory[];
  }>('/admin/marketplace/categories');
  return Array.isArray(data?.data) ? data.data : [];
}

/**
 * Creates a new custom marketplace category and attaches selected specifications.
 */
export async function createAdminMarketplaceCategory(
  payload: CreateMarketplaceCategoryPayload,
): Promise<AdminMarketplaceCategory> {
  const { data } = await api.post<{
    success?: boolean;
    data: AdminMarketplaceCategory;
  }>('/admin/marketplace/categories', payload);
  return data.data;
}

/**
 * Updates an existing marketplace category (system categories enforce
 * identity locks on defaultProductType and active status while permitting
 * non-breaking attachment/override updates).
 */
export async function updateAdminMarketplaceCategory(
  id: string,
  patch: UpdateMarketplaceCategoryPayload,
): Promise<AdminMarketplaceCategory> {
  const { data } = await api.patch<{
    success?: boolean;
    data: AdminMarketplaceCategory;
  }>(`/admin/marketplace/categories/${id}`, patch);
  return data.data;
}

/**
 * Fetches shared marketplace specifications for the admin library.
 */
export async function listAdminMarketplaceAttributes(params?: {
  search?: string;
  includeInactive?: boolean;
}): Promise<MarketplaceAttributeItem[]> {
  const { data } = await api.get<{
    success?: boolean;
    data?: MarketplaceAttributeItem[];
  }>('/admin/marketplace/attributes', { params });
  return Array.isArray(data?.data) ? data.data : [];
}

/**
 * Creates a reusable marketplace specification in the shared library.
 */
export async function createAdminMarketplaceAttribute(
  payload: CreateMarketplaceAttributePayload,
): Promise<MarketplaceAttributeItem> {
  const { data } = await api.post<{
    success?: boolean;
    data: MarketplaceAttributeItem;
  }>('/admin/marketplace/attributes', payload);
  return data.data;
}

/**
 * Updates or archives an existing shared specification with breaking-change guards.
 */
export async function updateAdminMarketplaceAttribute(
  id: string,
  patch: UpdateMarketplaceAttributePayload,
): Promise<MarketplaceAttributeItem> {
  const { data } = await api.patch<{
    success?: boolean;
    data: MarketplaceAttributeItem;
  }>(`/admin/marketplace/attributes/${id}`, patch);
  return data.data;
}
