import { z } from 'zod';

export const validateCouponSchema = z.strictObject({
  code: z.string().trim().min(1).max(40),
});

export type ValidateCouponDto = z.infer<typeof validateCouponSchema>;
