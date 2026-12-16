import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import type { Env } from '../../config/env.js';
import { OrdersService } from '../orders/orders.service.js';
import { Order } from '../orders/schemas/order.schema.js';
import type { PaymentWebhookDto } from './dto/payment-webhook.dto.js';

export type WebhookResult =
  'ignored' | 'confirmed' | 'cancelled' | 'pending' | 'amount_mismatch';

/** Payment statuses that end the purchase without money being taken. */
const CANCEL_STATUSES = new Set(['cancelled', 'expired']);

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly ordersService: OrdersService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  /**
   * Handles a Mercado Pago notification.
   *
   * The notification body is never trusted: only the payment id is used,
   * and the real status/amount are fetched from Mercado Pago with our token.
   * A forged call can at most trigger a lookup, never confirm an order.
   * Repeated notifications are idempotent (OrdersService.updateStatus).
   */
  async handle(dto: PaymentWebhookDto): Promise<WebhookResult> {
    const type = dto.type ?? dto.topic;
    if (type !== 'payment' || !dto.paymentId) return 'ignored';

    const accessToken = this.configService.get('MP_ACCESS_TOKEN', {
      infer: true,
    });
    if (!accessToken) {
      this.logger.warn(
        'Webhook received but MP_ACCESS_TOKEN is not configured',
      );
      return 'ignored';
    }

    // Errors here propagate as 5xx so Mercado Pago retries later.
    const payment = await new Payment(
      new MercadoPagoConfig({ accessToken }),
    ).get({ id: dto.paymentId });

    const orderId = payment.external_reference;
    if (!orderId || !/^[0-9a-fA-F]{24}$/.test(orderId)) {
      this.logger.warn(`Payment ${dto.paymentId} has no valid order reference`);
      return 'ignored';
    }

    const order = await this.orderModel
      .findById(orderId)
      .select('totalCents status')
      .exec();
    if (!order) {
      this.logger.warn(
        `Payment ${dto.paymentId} points to unknown order ${orderId}`,
      );
      return 'ignored';
    }

    if (payment.status === 'approved') {
      const paidCents = Math.round((payment.transaction_amount ?? 0) * 100);
      if (payment.currency_id !== 'BRL' || paidCents !== order.totalCents) {
        this.logger.error(
          `Payment ${dto.paymentId} amount ${paidCents} differs from order ${orderId} total ${order.totalCents}`,
        );
        return 'amount_mismatch';
      }
      return (await this.transition(orderId, 'CONFIRMED'))
        ? 'confirmed'
        : 'ignored';
    }

    if (payment.status && CANCEL_STATUSES.has(payment.status)) {
      if (order.status !== 'PENDING') return 'ignored';
      return (await this.transition(orderId, 'CANCELLED'))
        ? 'cancelled'
        : 'ignored';
    }

    // pending, in_process, rejected (the buyer can still retry in Checkout Pro)...
    return 'pending';
  }

  private async transition(orderId: string, next: 'CONFIRMED' | 'CANCELLED') {
    try {
      await this.ordersService.updateStatus(orderId, next);
      return true;
    } catch (error) {
      // e.g. order already CANCELLED: nothing to do, and no reason to retry.
      if (error instanceof ConflictException) {
        this.logger.warn(
          `Order ${orderId} could not move to ${next}: ${error.message}`,
        );
        return false;
      }
      throw error;
    }
  }
}
