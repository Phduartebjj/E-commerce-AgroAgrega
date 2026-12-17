import { describe, expect, it } from 'vitest';
import { envSchema } from './env.js';

const validEnv = {
  FRONTEND_URL: 'http://localhost:4200',
  MONGODB_URI: 'mongodb://localhost:27017/agroagrega',
  JWT_SECRET: 'a'.repeat(32),
};

describe('envSchema', () => {
  it('aceita FRONTEND_URL quando informado', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      FRONTEND_URL: 'http://localhost:4200',
    });

    expect(result.success && result.data.FRONTEND_URL).toEqual([
      'http://localhost:4200',
    ]);
  });

  it('aceita mais de uma URL em FRONTEND_URL separadas por vírgula', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      FRONTEND_URL: 'http://localhost:4200, https://example.com',
    });

    expect(result.success).toBe(true);
    expect(result.success && result.data.FRONTEND_URL).toEqual([
      'http://localhost:4200',
      'https://example.com',
    ]);
  });

  it('rejeita FRONTEND_URL inválida', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      FRONTEND_URL: 'invalid-url',
    });

    expect(result.success).toBe(false);
  });

  it('rejeita se uma FRONTEND_URL for válida e a outra inválida', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      FRONTEND_URL: 'http://localhost:4200, invalid-url',
    });

    expect(result.success).toBe(false);
  });

  it('rejeita produção sem as configurações de e-mail', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      NODE_ENV: 'production',
    });

    expect(result.success).toBe(false);
  });

  it('aceita produção com as configurações de e-mail', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      NODE_ENV: 'production',
      FRONTEND_PUBLIC_URL:
        'https://phduartebjj.github.io/E-commerce-AgroAgrega/',
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'no-reply@example.com',
    });

    expect(result.success).toBe(true);
  });

  it('aceita ambiente sem GOOGLE_CLIENT_ID', () => {
    const result = envSchema.safeParse(validEnv);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.GOOGLE_CLIENT_ID).toBeUndefined();
    }
  });

  it('aceita GOOGLE_CLIENT_ID quando informado', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      GOOGLE_CLIENT_ID: 'test-google-client-id',
    });

    expect(result.success).toBe(true);
  });

  it('rejeita GOOGLE_CLIENT_ID vazio quando informado', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      GOOGLE_CLIENT_ID: '',
    });

    expect(result.success).toBe(false);
  });

  it('aceita ambiente sem MP_WEBHOOK_SECRET', () => {
    const result = envSchema.safeParse(validEnv);

    expect(result.success).toBe(true);
    expect(result.success && result.data.MP_WEBHOOK_SECRET).toBeUndefined();
  });

  it('aceita MP_WEBHOOK_SECRET quando informado', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      MP_WEBHOOK_SECRET: 'webhook-secret-de-teste',
    });

    expect(result.success).toBe(true);
  });

  it('rejeita MP_WEBHOOK_SECRET vazio quando informado', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      MP_WEBHOOK_SECRET: '',
    });

    expect(result.success).toBe(false);
  });
});
