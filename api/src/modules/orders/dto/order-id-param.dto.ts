import { z } from 'zod';

export const orderIdParamSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'ID do pedido inválido');
