import { randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MercadoPagoConfig, Preference } from 'mercadopago';
import type { Env } from '../../config/env.js';
import { Order } from '../orders/schemas/order.schema.js';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly configService: ConfigService<Env, true>,
  ) { }

  async createPayment(orderId: string, userId: string) {
    const order = await this.findOwnedOrder(orderId, userId);
    if (!order) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pedido não encontrado.' });
    this.assertPaymentEligible(order);
    const accessToken = this.configService.get('MP_ACCESS_TOKEN', { infer: true });
    if (!accessToken) {
      this.logger.error('MP_ACCESS_TOKEN is not configured');
      throw new InternalServerErrorException({
        code: 'PAYMENT_NOT_CONFIGURED',
        message: 'O pagamento está temporariamente indisponível.',
      });
    }
    const idempotencyKey = await this.reservePreferenceRequest(orderId, userId, order);
    const [frontendUrl] = this.configService.getOrThrow('FRONTEND_URL', { infer: true });
    const siteUrl = this.configService.get('FRONTEND_PUBLIC_URL', { infer: true }) ?? frontendUrl;
    const siteBase = siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`;
    const backUrl = (result: string) => {
      const url = new URL('/orders', siteBase);
      url.searchParams.set('payment', result);
      url.searchParams.set('orderId', orderId);
      return url.toString();
    };
    const apiPublicUrl = this.configService.get('API_PUBLIC_URL', { infer: true });
    let response: { id?: string; init_point?: string };
    try {
      response = await new Preference(new MercadoPagoConfig({ accessToken })).create({
        body: {
          items: [{
            id: orderId, title: 'Pedido AgroAgrega', quantity: 1,
            unit_price: order.totalCents / 100, currency_id: 'BRL',
          }],
          external_reference: orderId,
          back_urls: {
            success: backUrl('success'),
            failure: backUrl('failure'),
            pending: backUrl('pending'),
          },
          ...(apiPublicUrl && {
            notification_url: new URL('/api/v1/payments/webhook', apiPublicUrl).toString(),
          }),
        },
        requestOptions: { idempotencyKey },
      });
    } catch (error) {
      this.logger.error(
        `Mercado Pago preference request failed for order ${orderId} (${error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new BadGatewayException({
        code: 'PAYMENT_PROVIDER_ERROR',
        message: 'Não foi possível iniciar o pagamento. Tente novamente.',
      });
    }
    if (!response.id || !response.init_point) {
      this.logger.error(`Mercado Pago returned an incomplete preference for order ${orderId}`);
      throw new BadGatewayException({
        code: 'PAYMENT_PROVIDER_ERROR',
        message: 'Não foi possível iniciar o pagamento. Tente novamente.',
      });
    }
    let persisted = false;
    try {
      const result = await this.orderModel.updateOne({
        _id: orderId,
        userId,
        status: 'PENDING',
        $or: [
          { mercadoPagoPreferenceId: { $exists: false } },
          { mercadoPagoPreferenceId: null },
          { mercadoPagoPreferenceId: response.id },
        ],
      }, { $set: { mercadoPagoPreferenceId: response.id } }).exec();
      persisted = result.matchedCount === 1;
      if (!persisted) {
        const latest = await this.findOwnedOrder(orderId, userId);
        persisted = latest?.status === 'PENDING' &&
          latest.mercadoPagoPreferenceId === response.id;
      }
    } catch (error) {
      this.logger.error(
        `Could not persist Mercado Pago preference for order ${orderId} (${error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new InternalServerErrorException({
        code: 'PAYMENT_PERSISTENCE_ERROR',
        message: 'Não foi possível registrar o pagamento. Tente novamente.',
      });
    }
    if (!persisted) throw new ConflictException({
      code: 'PAYMENT_NOT_ELIGIBLE',
      message: 'O pedido não está mais disponível para pagamento.',
    });
    return { preferenceId: response.id, init_point: response.init_point };
  }

  private async reservePreferenceRequest(orderId: string, userId: string, order: Order) {
    if (order.mercadoPagoPreferenceRequestId) return order.mercadoPagoPreferenceRequestId;
    const idempotencyKey = randomUUID();
    const claimed = await this.orderModel.findOneAndUpdate({
      _id: orderId,
      userId,
      status: 'PENDING',
      mercadoPagoPreferenceId: { $exists: false },
      mercadoPagoPreferenceRequestId: { $exists: false },
    }, { $set: { mercadoPagoPreferenceRequestId: idempotencyKey } }, { new: true })
      .select('+mercadoPagoPreferenceRequestId').exec();
    if (claimed) return idempotencyKey;
    const latest = await this.findOwnedOrder(orderId, userId);
    if (!latest) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pedido não encontrado.' });
    this.assertPaymentEligible(latest);
    if (latest.mercadoPagoPreferenceRequestId) return latest.mercadoPagoPreferenceRequestId;
    throw new ConflictException({ code: 'PAYMENT_IN_PROGRESS', message: 'Não foi possível iniciar o pagamento. Tente novamente.' });
  }

  private findOwnedOrder(orderId: string, userId: string) {
    return this.orderModel.findOne({ _id: orderId, userId })
      .select('+mercadoPagoPreferenceRequestId').exec();
  }

  private assertPaymentEligible(order: Order): void {
    if (order.status !== 'PENDING') throw new ConflictException({
      code: 'PAYMENT_NOT_ELIGIBLE',
      message: 'Este pedido não está disponível para pagamento.',
    });
    if (order.mercadoPagoPreferenceId) throw new ConflictException({
      code: 'PAYMENT_ALREADY_EXISTS',
      message: 'Este pedido já possui uma preferência de pagamento.',
    });
  }
}
