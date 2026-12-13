import { z } from 'zod';
import {
  PRODUCT_BRANDS,
  PRODUCT_CATEGORIES,
} from '../schemas/product.schema.js';

export const updateProductSchema = z.object({
  title: z.string().trim().min(3).max(100).optional(),
  description: z.string().trim().min(10).max(500).optional(),
  priceCents: z.number().int().positive().optional(),
  originalPriceCents: z.number().int().nonnegative().optional(),
  category: z.enum(PRODUCT_CATEGORIES).optional(),
  brand: z.enum(PRODUCT_BRANDS).optional(),
  images: z.array(z.string().url()).optional(),
  stock: z.number().int().nonnegative().optional(),
  rating: z.number().min(0).max(5).optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  weeklySales: z.number().int().nonnegative().optional(),
  originCep: z
    .string()
    .regex(/^\d{8}$/, 'O CEP de origem deve ter 8 dígitos')
    .optional(),
  active: z.boolean().optional(),
});

export type UpdateProductDto = z.infer<typeof updateProductSchema>;
