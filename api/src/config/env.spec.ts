import { describe, expect, it } from 'vitest';
import { envSchema } from './env.js';

const validEnv = {
  FRONTEND_URL: 'http://localhost:4200',
  MONGODB_URI: 'mongodb://localhost:27017/agroagrega',
  JWT_SECRET: 'a'.repeat(32),
};

describe('envSchema', () => {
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
});
