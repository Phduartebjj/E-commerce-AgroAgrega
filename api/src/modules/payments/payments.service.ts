import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import { Order } from '../orders/schemas/order.schema.js';
import type { Env } from '../../config/env.js';
import type { CreatePaymentDto } from './dto/create-payment.dto.js';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Order.name)
    private readonly orderModel: Model<Order>,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  /**
   * Cria um pagamento no Mercado Pago para um pedido existente.
   * Atualiza o pedido com o mercadoPagoPaymentId retornado.
   */
  async createPayment(dto: CreatePaymentDto) {
    const accessToken = this.configService.get('MP_ACCESS_TOKEN', {
      infer: true,
    });

    if (!accessToken) {
      throw new BadRequestException({
        code: 'PAYMENT_NOT_CONFIGURED',
        message:
          'O token de acesso do Mercado Pago não está configurado no servidor.',
      });
    }

    const order = await this.orderModel.findById(dto.orderId).exec();

    if (!order) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pedido não encontrado.',
      });
    }

    if (order.mercadoPagoPaymentId) {
      throw new BadRequestException({
        code: 'PAYMENT_ALREADY_EXISTS',
        message: 'Este pedido já possui um pagamento associado.',
      });
    }

    const { MercadoPagoConfig, Preference } = await import('mercadopago');

    const client = new MercadoPagoConfig({
      accessToken: accessToken,
    });

    const preference = new Preference(client);

    const response = await preference.create({
      body: {
        items: [
          {
            id: dto.orderId,
            title: 'Pedido AgroAgrega',
            quantity: 1,
            unit_price: order.totalCents / 100,
            currency_id: 'BRL',
          },
        ],
        external_reference: dto.orderId,
        notification_url: `${this.configService.get('FRONTEND_URL', {
          infer: true,
        })}/payments/webhook`,
      },
    });

    const mercadoPagoPaymentId = response.id;

    await this.orderModel
      .updateOne(
        { _id: dto.orderId },
        { $set: { mercadoPagoPaymentId } },
      )
      .exec();

    return {
      id: mercadoPagoPaymentId,
      status: (response as any).status,
      checkoutUrl: response.init_point,
      totalAmount: (response as any).transaction_amount,
    };
  }
}
