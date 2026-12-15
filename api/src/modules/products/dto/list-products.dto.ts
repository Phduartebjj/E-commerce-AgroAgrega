import { z } from 'zod';
import {
  PRODUCT_BRANDS,
  PRODUCT_CATEGORIES,
} from '../schemas/product.schema.js';

export const SORT_OPTIONS = ['relevant', 'price-asc', 'price-desc'] as const;
export type ProductSortOption = (typeof SORT_OPTIONS)[number];

const emptyToUndefined = (value: unknown) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' || trimmed === 'Todos' ? undefined : trimmed;
};

const normalizeBrands = (value: unknown) => {
  if (value === undefined) return undefined;
  const rawList = Array.isArray(value) ? value : [value];
  const brands = rawList
    .flatMap((item) => (typeof item === 'string' ? item.split(',') : []))
    .map((brand) => brand.trim())
    .filter(Boolean);

  return brands.length > 0 ? brands : undefined;
};

export const listProductsQuerySchema = z
  .object({
    search: z.preprocess(
      (value) =>
        typeof value === 'string' && value.trim() === '' ? undefined : value,
      z.string().trim().max(120).optional(),
    ),
    category: z.preprocess(
      emptyToUndefined,
      z.enum(PRODUCT_CATEGORIES).optional(),
    ),
    brand: z.preprocess(
      normalizeBrands,
      z.array(z.enum(PRODUCT_BRANDS)).optional(),
    ),
    minPriceCents: z.coerce.number().int().min(0).optional(),
    maxPriceCents: z.coerce.number().int().min(0).optional(),
    sort: z.enum(SORT_OPTIONS).default('relevant'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
  })
  .refine(
    (query) =>
      query.minPriceCents === undefined ||
      query.maxPriceCents === undefined ||
      query.minPriceCents <= query.maxPriceCents,
    {
      message: 'minPriceCents não pode ser maior que maxPriceCents',
      path: ['minPriceCents'],
    },
  );

export const productIdParamSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'ID de produto inválido');

export type ListProductsQueryDto = z.infer<typeof listProductsQuerySchema>;
