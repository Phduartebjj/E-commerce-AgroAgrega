import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type { Env } from '../../config/env.js';
import { EmailService } from './email.service.js';

const { sendMock } = vi.hoisted(() => ({
  sendMock: vi.fn(),
}));

vi.mock('resend', () => {
  class ResendMock {
    emails = { send: sendMock };

    constructor(_apiKey: string) {}
  }

  return {
    Resend: vi.fn(ResendMock),
  };
});

const makeService = (values: Record<string, string | undefined>) => {
  const configService = {
    get: vi.fn((key: string) => values[key]),
  };

  return new EmailService(
    configService as unknown as ConfigService<Env, true>,
  );
};

describe('EmailService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendMock.mockResolvedValue({
      data: { id: 'email-test-id' },
      error: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('envia o e-mail pelo Resend com link HTML e texto', async () => {
    const service = makeService({
      NODE_ENV: 'production',
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'AgroAgrega <no-reply@example.com>',
    });

    const resetUrl =
      'https://example.com/reset-password?token=abc&source=recovery';

    await service.sendPasswordReset('teste@agro.com', resetUrl);

    expect(Resend).toHaveBeenCalledWith('re_test_key');
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'AgroAgrega <no-reply@example.com>',
        to: 'teste@agro.com',
        subject: 'Recuperação de senha - AgroAgrega',
        html: expect.stringContaining('&amp;source=recovery'),
        text: expect.stringContaining(resetUrl),
      }),
    );
  });

  it('mantém a simulação em desenvolvimento sem credenciais', async () => {
    const service = makeService({
      NODE_ENV: 'development',
    });
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    await service.sendPasswordReset(
      'teste@agro.com',
      'http://localhost:4200/reset-password?token=abc',
    );

    expect(logSpy).toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
    expect(Resend).not.toHaveBeenCalled();
  });

  it('rejeita a configuração sem credenciais em produção', async () => {
    const service = makeService({
      NODE_ENV: 'production',
    });

    await expect(
      service.sendPasswordReset('teste@agro.com', 'https://example.com/reset'),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(sendMock).not.toHaveBeenCalled();
  });

  it('trata erro retornado pelo Resend', async () => {
    const service = makeService({
      NODE_ENV: 'production',
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'no-reply@example.com',
    });

    sendMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid sender' },
    });

    await expect(
      service.sendPasswordReset(
        'teste@agro.com',
        'https://example.com/reset',
      ),
    ).rejects.toThrow('Não foi possível enviar o e-mail de recuperação.');
  });
});
