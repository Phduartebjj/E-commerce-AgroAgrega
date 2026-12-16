import { z } from 'zod';
import { productIdParamSchema } from '../../products/dto/list-products.dto.js';

export const cartSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        productId: productIdParamSchema.toLowerCase(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .refine(
      (items) =>
        new Set(items.map((item) => item.productId)).size === items.length,
      'Informe cada produto apenas uma vez.',
    ),
});

export type CartDto = z.infer<typeof cartSchema>;
