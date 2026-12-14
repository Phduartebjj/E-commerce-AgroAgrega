import { z } from 'zod';
import { productIdParamSchema } from '../../products/dto/list-products.dto.js';

export const createPaymentSchema = z.object({
  orderId: productIdParamSchema,
});

export type CreatePaymentDto = z.infer<typeof createPaymentSchema>;
