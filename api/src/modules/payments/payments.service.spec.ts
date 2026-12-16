import { BadGatewayException, ConflictException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import type { Env } from '../../config/env.js';
import { Order } from '../orders/schemas/order.schema.js';
import { PaymentsService } from './payments.service.js';

const { createPreference } = vi.hoisted(() => ({ createPreference: vi.fn() }));
vi.mock('mercadopago', () => ({
  MercadoPagoConfig: class { constructor(_config: { accessToken: string }) { } },
  Preference: class { create(options: unknown) { return createPreference(options); } },
}));
const orderId = '665f1a2b3c4d5e6f7a8b9c0d';
const ownerId = '665f1a2b3c4d5e6f7a8b9c0e';
const initPoint = 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123';
function harness(initial?: Record<string, unknown> | null, token = 'token', failSave = false, apiPublicUrl?: string, frontendPublicUrl?: string) {
  let order: Record<string, unknown> | null = initial === undefined ? {
    _id: new Types.ObjectId(orderId), userId: new Types.ObjectId(ownerId),
    status: 'PENDING', totalCents: 73982,
    items: [{ title: 'Persisted item', quantity: 2, unitPriceCents: 39990 }],
  } : initial;
  const query = (run: () => Promise<unknown>) => ({ select: () => query(run), exec: run });
  const findOne = vi.fn((filter: { _id: string; userId: string }) => query(async () =>
    order && String(order._id) === filter._id && String(order.userId) === filter.userId
      ? { ...order } : null,
  ));
  const findOneAndUpdate = vi.fn((_filter: unknown, update: { $set: Record<string, string> }) =>
    query(async () => {
      if (!order || order.status !== 'PENDING' || order.mercadoPagoPreferenceRequestId || order.mercadoPagoPreferenceId) return null;
      order = { ...order, ...update.$set };
      return { ...order };
    }),
  );
  const updateOne = vi.fn((_filter: unknown, update: { $set: Record<string, string> }) => ({
    exec: vi.fn(async () => {
      if (failSave) throw new Error('database unavailable');
      if (!order || order.status !== 'PENDING') return { matchedCount: 0 };
      order = { ...order, ...update.$set };
      return { matchedCount: 1 };
    }),
  }));
  const model = { findOne, findOneAndUpdate, updateOne } as unknown as Model<Order>;
  const config = {
    get: vi.fn((key: string) => key === 'MP_ACCESS_TOKEN' ? token : key === 'API_PUBLIC_URL' ? apiPublicUrl : key === 'FRONTEND_PUBLIC_URL' ? frontendPublicUrl : undefined),
    getOrThrow: vi.fn(() => ['http://localhost:4200']),
  } as unknown as ConfigService<Env, true>;
  return { service: new PaymentsService(model, config), findOne, findOneAndUpdate, updateOne, getOrder: () => order };
}
describe('PaymentsService', () => {
  beforeEach(() => {
    createPreference.mockReset();
    createPreference.mockResolvedValue({ id: 'preference-123', init_point: initPoint });
  });

  it('creates a preference from persisted cents and saves its semantic ID', async () => {
    const { service, updateOne } = harness();
    await expect(service.createPayment(orderId, ownerId)).resolves.toEqual({
      preferenceId: 'preference-123', init_point: initPoint,
    });
    const request = createPreference.mock.calls[0][0];
    expect(request.body).toMatchObject({
      items: [{ id: orderId, quantity: 1, unit_price: 739.82, currency_id: 'BRL' }],
      external_reference: orderId,
      back_urls: {
        success: expect.stringContaining('/orders?payment=success'),
        failure: expect.stringContaining('/orders?payment=failure'),
        pending: expect.stringContaining('/orders?payment=pending'),
      },
    });
    expect(request.body).not.toHaveProperty('notification_url');
    expect(request.requestOptions.idempotencyKey).toBeTruthy();
    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: orderId, userId: ownerId }),
      { $set: { mercadoPagoPreferenceId: 'preference-123' } },
    );
  });

  it('sends notification_url when API_PUBLIC_URL is configured', async () => {
    await harness(undefined, 'token', false, 'https://api.agroagrega.test').service.createPayment(orderId, ownerId);
    expect(createPreference.mock.calls[0][0].body.notification_url)
      .toBe('https://api.agroagrega.test/api/v1/payments/webhook');
  });

  it('keeps the site path in back_urls when FRONTEND_PUBLIC_URL is set', async () => {
    await harness(undefined, 'token', false, undefined, 'https://user.github.io/E-commerce-AgroAgrega')
      .service.createPayment(orderId, ownerId);
    expect(createPreference.mock.calls[0][0].body.back_urls.success)
      .toBe(`https://user.github.io/E-commerce-AgroAgrega/orders?payment=success&orderId=${orderId}`);
  });

  it('hides another user’s order and rejects ineligible or duplicate orders', async () => {
    const missing = harness({
      _id: new Types.ObjectId(orderId), userId: new Types.ObjectId(), status: 'PENDING',
    });
    await expect(missing.service.createPayment(orderId, ownerId)).rejects.toThrow(NotFoundException);
    for (const order of [
      { status: 'CANCELLED' }, { status: 'CONFIRMED' },
      { status: 'PENDING', mercadoPagoPreferenceId: 'existing' },
    ]) {
      const current = harness({
        _id: new Types.ObjectId(orderId), userId: new Types.ObjectId(ownerId),
        totalCents: 100, ...order,
      });
      await expect(current.service.createPayment(orderId, ownerId)).rejects.toThrow(ConflictException);
    }
    expect(createPreference).not.toHaveBeenCalled();
  });

  it('reports missing server configuration and sanitizes SDK failures', async () => {
    await expect(harness(undefined, '').service.createPayment(orderId, ownerId)).rejects.toThrow(InternalServerErrorException);
    createPreference.mockRejectedValue(new Error('private token'));
    const error = await harness().service.createPayment(orderId, ownerId).then(
      () => undefined, (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(BadGatewayException);
    if (error instanceof BadGatewayException) {
      expect(JSON.stringify(error.getResponse())).not.toContain('private token');
    }
  });

  it('reuses the persisted idempotency key after a save failure and for concurrent calls', async () => {
    const failed = harness(undefined, 'token', true);
    await expect(failed.service.createPayment(orderId, ownerId)).rejects.toThrow(InternalServerErrorException);
    const key = failed.getOrder()?.mercadoPagoPreferenceRequestId;
    expect(key).toBe(createPreference.mock.calls[0][0].requestOptions.idempotencyKey);

    failed.updateOne.mockImplementationOnce(() => ({
      exec: vi.fn(async () => {
        Object.assign(failed.getOrder()!, { mercadoPagoPreferenceId: 'preference-123' });
        return { matchedCount: 1 };
      }),
    }));
    await expect(failed.service.createPayment(orderId, ownerId)).resolves.toMatchObject({ preferenceId: 'preference-123' });

    const concurrent = harness();
    await Promise.all([
      concurrent.service.createPayment(orderId, ownerId),
      concurrent.service.createPayment(orderId, ownerId),
    ]);
    expect(createPreference.mock.calls[2][0].requestOptions).toEqual(createPreference.mock.calls[3][0].requestOptions);
  });
});
