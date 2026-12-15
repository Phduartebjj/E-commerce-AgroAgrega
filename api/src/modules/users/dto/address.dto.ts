import { z } from 'zod';

const cepSchema = z
  .string()
  .trim()
  .regex(/^\d{5}-?\d{3}$/, 'O CEP deve conter 8 dígitos, com ou sem hífen')
  .transform((cep) => cep.replace('-', ''));

const addressFields = {
  fullName: z.string().trim().min(1),
  cep: cepSchema,
  address: z.string().trim().min(1),
  number: z.string().trim().min(1),
  neighborhood: z.string().trim().min(1),
  city: z.string().trim().min(1),
  state: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'O estado deve conter 2 letras')
    .transform((state) => state.toUpperCase()),
  complement: z.string().trim().optional(),
  referencePoint: z.string().trim().optional(),
};

export const createAddressSchema = z.object(addressFields).strict();
export const updateAddressSchema = createAddressSchema
  .partial()
  .refine((address) => Object.keys(address).length > 0, {
    message: 'Informe pelo menos um campo para atualizar',
  });

export type CreateAddressDto = z.infer<typeof createAddressSchema>;
export type UpdateAddressDto = z.infer<typeof updateAddressSchema>;
