import api from '@/lib/axios.ts';
import type {
  AdminMarketplaceCategory,
  CreateMarketplaceCategoryPayload,
  UpdateMarketplaceCategoryPayload,
} from '@/types/index.ts';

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
 * per-category product counts.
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
 * Creates a new custom marketplace category with attribute definitions.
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
 * server-side locks on definitions, defaultProductType, and active status).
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
