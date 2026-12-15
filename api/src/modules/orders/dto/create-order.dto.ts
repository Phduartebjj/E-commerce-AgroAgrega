import { z } from 'zod';
import { productIdParamSchema } from '../../products/dto/list-products.dto.js';
import { PAYMENT_METHODS, SHIPPING_OPTIONS } from '../schemas/order.schema.js';

const orderItemInputSchema = z.strictObject({
  productId: productIdParamSchema,

  quantity: z.number().int().min(1).max(99),
});

const shippingAddressInputSchema = z.strictObject({
  fullName: z.string().trim().min(3).max(80),

  cep: z.preprocess(
    (value) =>
      typeof value === 'string' ? value.trim().replace('-', '') : value,
    z.string().regex(/^\d{8}$/, 'CEP deve conter 8 dígitos'),
  ),

  address: z.string().trim().min(1).max(160),
  number: z.string().trim().min(1).max(20),
  neighborhood: z.string().trim().min(1).max(80),
  city: z.string().trim().min(1).max(80),

  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'UF inválida'),

  complement: z.string().trim().max(120).optional(),
  referencePoint: z.string().trim().max(120).optional(),
});

const couponCodeInputSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,30}(?:-\d{8})?$/, 'Código de cupom inválido')
  .optional();

export const createOrderSchema = z.strictObject({
  items: z
    .array(orderItemInputSchema)
    .min(1, 'O pedido deve conter pelo menos um item')
    .max(100)
    .refine(
      (items) =>
        new Set(items.map((item) => item.productId)).size === items.length,
      'Não repita produtos no pedido',
    ),

  shippingAddress: shippingAddressInputSchema,

  couponCode: couponCodeInputSchema,

  shippingOption: z.enum(SHIPPING_OPTIONS).optional(),

  paymentMethod: z.enum(PAYMENT_METHODS),
});

export type CreateOrderDto = z.infer<typeof createOrderSchema>;
