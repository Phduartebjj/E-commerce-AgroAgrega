import { z } from 'zod';
import { STATUS } from '../schemas/order.schema.js';

export const updateAdminOrderStatusSchema = z.object({
  status: z.enum(STATUS),
});

export type UpdateAdminOrderStatusDto = z.infer<
  typeof updateAdminOrderStatusSchema
>;
