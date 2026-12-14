import { z } from 'zod';

export const createPaymentSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'ID do pedido inválido');

export type CreatePaymentDto = z.infer<typeof createPaymentSchema>;
