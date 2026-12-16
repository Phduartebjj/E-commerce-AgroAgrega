import { describe, expect, it } from 'vitest';
import {
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.dto.js';

const strongPassword = 'AgroSenha123!';

const weakPasswords = [
  { description: 'sem letra maiúscula', password: 'agrosenha123!' },
  { description: 'sem letra minúscula', password: 'AGROSENHA123!' },
  { description: 'sem número', password: 'AgroSenha!!' },
  { description: 'sem caractere especial', password: 'AgroSenha123' },
  { description: 'com espaço, mas sem símbolo', password: 'AgroSenha 123' },
  { description: 'com menos de 8 caracteres', password: 'Ag1!' },
  { description: 'com mais de 72 caracteres', password: `${'A'.repeat(70)}a1!` },
];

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

describe('Password policy', () => {
  it('aceita senha forte no cadastro e na redefinição', () => {
    expect(
      registerSchema.safeParse({
        name: 'Teste',
        email: 'teste@agro.com',
        password: strongPassword,
      }).success,
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        token: 'a'.repeat(64),
        password: strongPassword,
      }).success,
    ).toBe(true);
  });

  it.each(weakPasswords)(
    'rejeita senha $description no cadastro e na redefinição',
    ({ password }) => {
      expect(
        registerSchema.safeParse({
          name: 'Teste',
          email: 'teste@agro.com',
          password,
        }).success,
      ).toBe(false);

      expect(
        resetPasswordSchema.safeParse({
          token: 'a'.repeat(64),
          password,
        }).success,
      ).toBe(false);
    },
  );
});

describe('Reset password DTO', () => {
  it('rejeita token fora do formato SHA-256 hexadecimal', () => {
    expect(
      resetPasswordSchema.safeParse({
        token: 'token-invalido',
        password: strongPassword,
      }).success,
    ).toBe(false);
  });
});
