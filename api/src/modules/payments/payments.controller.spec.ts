import { createHmac } from 'node:crypto';
import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../../config/env.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PaymentWebhookService } from './payment-webhook.service.js';

const WEBHOOK_SECRET = 'test-webhook-secret';
const PAYMENT_ID = '123456789';
const REQUEST_ID = 'request-test-123';

function createSignature(
  dataId: string,
  requestId: string,
  secret: string,
): string {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  const hash = createHmac('sha256', secret).update(manifest).digest('hex');

  return `ts=${timestamp},v1=${hash}`;
}

function setup(options: { secret?: string } = { secret: WEBHOOK_SECRET }) {
  const handleWebhook = vi.fn().mockResolvedValue('confirmed');
  const getWebhookSecret = vi.fn(() => options.secret);

  const paymentsService = {
    createPayment: vi.fn(),
  } as unknown as PaymentsService;

  const paymentWebhookService = {
    handle: handleWebhook,
  } as unknown as PaymentWebhookService;

  const configService = {
    get: getWebhookSecret,
  } as unknown as ConfigService<Env, true>;

  const controller = new PaymentsController(
    paymentsService,
    paymentWebhookService,
    configService,
  );

  return { controller, handleWebhook, getWebhookSecret };
}

describe('PaymentsController', () => {
  it('processa a notificação quando a assinatura HMAC é válida', async () => {
    const { controller, handleWebhook, getWebhookSecret } = setup();
    const signature = createSignature(
      PAYMENT_ID,
      REQUEST_ID,
      WEBHOOK_SECRET,
    );

    await expect(
      controller.webhook(
        {
          type: 'payment',
          data: { id: 'untrusted-body-payment-id' },
        },
        { 'data.id': PAYMENT_ID },
        signature,
        REQUEST_ID,
      ),
    ).resolves.toEqual({ received: true, result: 'confirmed' });

    expect(getWebhookSecret).toHaveBeenCalledWith('MP_WEBHOOK_SECRET');
    expect(handleWebhook).toHaveBeenCalledWith({
      type: 'payment',
      paymentId: PAYMENT_ID,
    });
  });

  it('rejeita uma assinatura inválida com HTTP 401', async () => {
    const { controller, handleWebhook } = setup();
    const invalidSignature =
      `ts=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}`;

    await expect(
      controller.webhook(
        { type: 'payment' },
        { 'data.id': PAYMENT_ID },
        invalidSignature,
        REQUEST_ID,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(handleWebhook).not.toHaveBeenCalled();
  });

  it('rejeita uma notificação sem o header x-signature', async () => {
    const { controller, handleWebhook } = setup();

    await expect(
      controller.webhook(
        { type: 'payment' },
        { 'data.id': PAYMENT_ID },
        undefined,
        REQUEST_ID,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(handleWebhook).not.toHaveBeenCalled();
  });

  it('não processa notificações quando MP_WEBHOOK_SECRET não está configurada', async () => {
    const { controller, handleWebhook } = setup({ secret: undefined });

    await expect(
      controller.webhook(
        { type: 'payment' },
        { 'data.id': PAYMENT_ID },
        createSignature(PAYMENT_ID, REQUEST_ID, WEBHOOK_SECRET),
        REQUEST_ID,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(handleWebhook).not.toHaveBeenCalled();
  });
});
