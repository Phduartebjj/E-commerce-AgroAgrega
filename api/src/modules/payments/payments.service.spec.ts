import { NotFoundException, BadRequestException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { Order } from '../orders/schemas/order.schema.js';
import type { Env } from '../../config/env.js';
import type { CreatePaymentDto } from './dto/create-payment.dto.js';
import { PaymentsService } from './payments.service.js';

vi.mock('mercadopago', () => {
  const MercadoPagoConfig = vi.fn().mockImplementation(function () {
    this.config = {};
  });
  const Preference = vi.fn().mockImplementation(function () {
    this.create = vi.fn().mockResolvedValue({
      id: 'mp-payment-123',
      status: 'approved',
      init_point:
        'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123',
      transaction_amount: 150.9,
    });
  });
  return { MercadoPagoConfig, Preference };
});

const objectId = new Types.ObjectId('665f1a2b3c4d5e6f7a8b9c0d');

const fakeOrder = {
  _id: objectId,
  totalCents: 15090,
  mercadoPagoPaymentId: undefined,
};

function makeService() {
  const execFind = vi.fn().mockResolvedValue(fakeOrder);
  const findById = vi.fn().mockReturnValue({ exec: execFind });
  const execUpdate = vi.fn().mockResolvedValue({ modifiedCount: 1 });
  const updateOne = vi.fn().mockReturnValue({ exec: execUpdate });
  const model = {
    findById,
    updateOne,
  } as unknown as Model<Order>;

  const configService = {
    get: vi.fn((key: string) => {
      if (key === 'MP_ACCESS_TOKEN') return 'test-access-token';
      if (key === 'FRONTEND_URL') return 'http://localhost:4200';
      return undefined;
    }),
  } as unknown as ConfigService<Env, true>;

  const service = new PaymentsService(model, configService);
  return { service, model, findById, updateOne, configService };
}

describe('PaymentsService', () => {
  describe('createPayment', () => {
    it('cria pagamento no Mercado Pago e atualiza o pedido', async () => {
      const { service, findById, updateOne } = makeService();

      const dto = { orderId: objectId.toString() } as CreatePaymentDto;

      const result = await service.createPayment(dto);

      expect(findById).toHaveBeenCalledWith(objectId.toString());
      expect(updateOne).toHaveBeenCalledWith(
        { _id: objectId.toString() },
        { $set: { mercadoPagoPaymentId: 'mp-payment-123' } },
      );
      expect(result.id).toBe('mp-payment-123');
      expect(result.status).toBe('approved');
      expect(result.checkoutUrl).toContain('mercadopago.com.br');
    });

    it('lança NotFoundException quando o pedido não existe', async () => {
      const { service, model } = makeService();

      vi.mocked(model.findById).mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      });

      await expect(
        service.createPayment({ orderId: objectId.toString() }),
      ).rejects.toThrow(NotFoundException);
    });

    it('lança BadRequestException quando MP_ACCESS_TOKEN não está configurado', async () => {
      const { service, configService } = makeService();

      vi.mocked(configService.get).mockReturnValueOnce(undefined);

      await expect(
        service.createPayment({ orderId: objectId.toString() }),
      ).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando o pedido já tem pagamento', async () => {
      const { configService } = makeService();

      const orderWithPayment = {
        ...fakeOrder,
        mercadoPagoPaymentId: 'mp-payment-existing',
      };
      const exec = vi.fn().mockResolvedValue(orderWithPayment);
      const findById = vi.fn().mockReturnValue({ exec });
      const model = {
        findById,
      } as unknown as Model<Order>;

      const svc = new PaymentsService(model, configService);

      await expect(
        svc.createPayment({ orderId: objectId.toString() }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
