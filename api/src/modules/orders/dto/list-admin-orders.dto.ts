import { z } from 'zod';
import { STATUS } from '../schemas/order.schema.js';

export const listAdminOrdersQuerySchema = z.object({
  status: z.enum(STATUS).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListAdminOrdersQueryDto = z.infer<
  typeof listAdminOrdersQuerySchema
>;
