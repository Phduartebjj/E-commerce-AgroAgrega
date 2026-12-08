import { z } from 'zod';
import {
  PRODUCT_BRANDS,
  PRODUCT_CATEGORIES,
} from '../schemas/product.schema.js';

const productFields = {
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(500),
  priceCents: z.number().int().positive(),
  originalPriceCents: z.number().int().nonnegative().optional(),
  category: z.enum(PRODUCT_CATEGORIES),
  brand: z.enum(PRODUCT_BRANDS).optional(),
  images: z.array(z.string().trim().min(1)).optional(),
  stock: z.number().int().nonnegative(),
};

export const createProductSchema = z
  .object({
    ...productFields,
    stock: productFields.stock.default(50),
  })
  .strict();

export type CreateProductDto = z.infer<typeof createProductSchema>;
