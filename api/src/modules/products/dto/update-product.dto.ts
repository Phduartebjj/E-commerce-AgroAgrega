import { z } from 'zod';
import { createProductSchema } from './create-product.dto.js';

export const updateProductSchema = createProductSchema
  .omit({ stock: true })
  .partial()
  .extend({ stock: z.number().int().nonnegative().optional() })
  .strict()
  .refine((product) => Object.keys(product).length > 0, {
    message: 'Informe ao menos um campo para atualizar',
  });

export type UpdateProductDto = z.infer<typeof updateProductSchema>;
