import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import type { Env } from '../../config/env.js';
import { OrdersService } from '../orders/orders.service.js';
import { Order } from '../orders/schemas/order.schema.js';
import { PaymentWebhookService } from './payment-webhook.service.js';

const { getPayment } = vi.hoisted(() => ({ getPayment: vi.fn() }));
vi.mock('mercadopago', () => ({
  MercadoPagoConfig: class {
    constructor(_config: { accessToken: string }) {}
  },
  Payment: class {
    get(options: unknown) {
      return getPayment(options);
    }
  },
}));

const orderId = new Types.ObjectId().toString();

function harness(
  order: Partial<Order> | null = { totalCents: 73982, status: 'PENDING' },
  token = 'token',
) {
  const findById = vi.fn(() => ({
    select: () => ({ exec: async () => order }),
  }));
  const updateStatus = vi.fn(async () => ({}));
  const service = new PaymentWebhookService(
    { findById } as unknown as Model<Order>,
    { updateStatus } as unknown as OrdersService,
    { get: vi.fn(() => token) } as unknown as ConfigService<Env, true>,
  );
  return { service, updateStatus, findById };
}

const approved = {
  status: 'approved',
  external_reference: orderId,
  transaction_amount: 739.82,
  currency_id: 'BRL',
};

describe('PaymentWebhookService', () => {
  beforeEach(() => getPayment.mockReset());

  it('confirma o pedido quando o pagamento aprovado bate com o total do banco', async () => {
    getPayment.mockResolvedValue(approved);
    const { service, updateStatus } = harness();
    await expect(
      service.handle({ type: 'payment', paymentId: '123' }),
    ).resolves.toBe('confirmed');
    expect(getPayment).toHaveBeenCalledWith({ id: '123' });
    expect(updateStatus).toHaveBeenCalledWith(orderId, 'CONFIRMED');
  });

  it('não confirma quando o valor pago é diferente do total do pedido', async () => {
    getPayment.mockResolvedValue({ ...approved, transaction_amount: 1 });
    const { service, updateStatus } = harness();
    await expect(
      service.handle({ type: 'payment', paymentId: '123' }),
    ).resolves.toBe('amount_mismatch');
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('cancela pedido pendente quando o pagamento expira ou é cancelado', async () => {
    getPayment.mockResolvedValue({ ...approved, status: 'cancelled' });
    const { service, updateStatus } = harness();
    await expect(
      service.handle({ type: 'payment', paymentId: '123' }),
    ).resolves.toBe('cancelled');
    expect(updateStatus).toHaveBeenCalledWith(orderId, 'CANCELLED');
  });

  it('não mexe no pedido quando o pagamento foi recusado (cliente pode tentar de novo)', async () => {
    getPayment.mockResolvedValue({ ...approved, status: 'rejected' });
    const { service, updateStatus } = harness();
    await expect(
      service.handle({ type: 'payment', paymentId: '123' }),
    ).resolves.toBe('pending');
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('ignora notificações que não são de pagamento, sem token ou sem pedido', async () => {
    const { service } = harness();
    await expect(
      service.handle({ type: 'merchant_order', paymentId: '1' }),
    ).resolves.toBe('ignored');
    await expect(
      harness(undefined, '').service.handle({
        type: 'payment',
        paymentId: '1',
      }),
    ).resolves.toBe('ignored');
    getPayment.mockResolvedValue({
      ...approved,
      external_reference: 'nao-e-id',
    });
    await expect(
      service.handle({ type: 'payment', paymentId: '1' }),
    ).resolves.toBe('ignored');
    getPayment.mockResolvedValue(approved);
    await expect(
      harness(null).service.handle({ type: 'payment', paymentId: '1' }),
    ).resolves.toBe('ignored');
  });

  it('trata conflito de status como já processado', async () => {
    getPayment.mockResolvedValue(approved);
    const { service, updateStatus } = harness();
    updateStatus.mockRejectedValueOnce(new ConflictException('já cancelado'));
    await expect(
      service.handle({ type: 'payment', paymentId: '1' }),
    ).resolves.toBe('ignored');
  });

  it('propaga erro do Mercado Pago para ele tentar de novo depois', async () => {
    getPayment.mockRejectedValueOnce(new Error('timeout'));
    const { service } = harness();
    await expect(
      service.handle({ type: 'payment', paymentId: '1' }),
    ).rejects.toThrow('timeout');
  });
});
