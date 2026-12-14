import { z } from 'zod';

export const shippingQuoteSchema = z.strictObject({
  productId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, 'ID de produto inválido'),

  quantity: z
    .number()
    .int()
    .min(1)
    .max(100, 'A quantidade máxima por consulta é 100'),

  destinationCep: z
    .string()
    .trim()
    .regex(/^\d{5}-?\d{3}$/, 'CEP deve conter 8 dígitos')
    .transform((cep) => cep.replace('-', '')),
});

export type ShippingQuoteDto = z.infer<typeof shippingQuoteSchema>;
