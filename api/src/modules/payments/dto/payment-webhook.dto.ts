import { z } from 'zod';

/**
 * Mercado Pago sends the payment id in the body (`data.id`) and,
 * depending on the notification type, also in the query string.
 * Only the id is trusted: the payment itself is re-fetched from the API.
 */
export const paymentWebhookSchema = z.object({
  type: z.string().optional(),
  topic: z.string().optional(),
  paymentId: z
    .union([z.string(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^\d+$/, 'ID de pagamento inválido'))
    .optional(),
});

export type PaymentWebhookDto = z.infer<typeof paymentWebhookSchema>;
