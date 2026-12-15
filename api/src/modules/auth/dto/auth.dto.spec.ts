import { describe, expect, it } from 'vitest';
import { forgotPasswordSchema, resetPasswordSchema } from './auth.dto.js';

describe('Forgot password DTO', () => {
  it('normaliza o e-mail', () => {
    const result = forgotPasswordSchema.parse({
      email: ' TESTE@AGRO.COM ',
    });

    expect(result.email).toBe('teste@agro.com');
  });

  it('rejeita um e-mail inválido', () => {
    expect(
      forgotPasswordSchema.safeParse({
        email: 'email-invalido',
      }).success,
    ).toBe(false);
  });
});

describe('Reset password DTO', () => {
  it('aceita token válido e senha dentro dos limites', () => {
    const result = resetPasswordSchema.safeParse({
      token: 'a'.repeat(64),
      password: 'senha123',
    });

    expect(result.success).toBe(true);
  });

  it('rejeita token fora do formato SHA-256 hexadecimal', () => {
    expect(
      resetPasswordSchema.safeParse({
        token: 'token-invalido',
        password: 'senha123',
      }).success,
    ).toBe(false);
  });

  it('rejeita senha com menos de 8 caracteres', () => {
    expect(
      resetPasswordSchema.safeParse({
        token: 'a'.repeat(64),
        password: '1234567',
      }).success,
    ).toBe(false);
  });

  it('rejeita senha com mais de 72 caracteres', () => {
    expect(
      resetPasswordSchema.safeParse({
        token: 'a'.repeat(64),
        password: 'a'.repeat(73),
      }).success,
    ).toBe(false);
  });
});
