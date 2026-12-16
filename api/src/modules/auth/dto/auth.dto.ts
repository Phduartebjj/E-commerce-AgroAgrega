import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.')
  .regex(/[A-Z]/, 'A senha deve conter uma letra maiúscula.')
  .regex(/[a-z]/, 'A senha deve conter uma letra minúscula.')
  .regex(/[0-9]/, 'A senha deve conter um número.')
  .regex(/[^A-Za-z0-9\s]/, 'A senha deve conter um caractere especial.');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  password: strongPasswordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export type RegisterDto = z.infer<typeof registerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;

export const googleLoginSchema = z.object({
  idToken: z.string().trim().min(1).max(8192),
});

export type GoogleLoginDto = z.infer<typeof googleLoginSchema>;
export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  password: strongPasswordSchema,
});

export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
