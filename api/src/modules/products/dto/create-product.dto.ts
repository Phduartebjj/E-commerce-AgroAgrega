import { z } from 'zod';
import {
  PRODUCT_BRANDS,
  PRODUCT_CATEGORIES,
} from '../schemas/product.schema.js';

export const createProductSchema = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(500),
  priceCents: z.number().int().positive(),
  originalPriceCents: z.number().int().nonnegative().optional(),
  category: z.enum(PRODUCT_CATEGORIES),
  brand: z.enum(PRODUCT_BRANDS).optional(),
  images: z.array(z.string().url()).default([]),
  stock: z.number().int().nonnegative(),
  rating: z.number().min(0).max(5).default(0),
  reviewCount: z.number().int().nonnegative().default(0),
  weeklySales: z.number().int().nonnegative().default(0),
  originCep: z.string().regex(/^\d{8}$/, 'O CEP de origem deve ter 8 dígitos'),
  active: z.boolean().default(true),
});

export type CreateProductDto = z.infer<typeof createProductSchema>;
