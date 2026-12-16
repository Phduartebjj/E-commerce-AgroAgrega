import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import {
  InvalidWebhookSignatureError,
  WebhookSignatureValidator,
} from 'mercadopago';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface.js';
import type { Env } from '../../config/env.js';
import { PaymentsService } from './payments.service.js';
import { PaymentWebhookService } from './payment-webhook.service.js';
import {
  createPaymentSchema,
  type CreatePaymentDto,
} from './dto/create-payment.dto.js';
import { paymentWebhookSchema } from './dto/payment-webhook.dto.js';

type WebhookBody = {
  type?: string;
  topic?: string;
  data?: { id?: unknown };
};

type WebhookQuery = {
  type?: string;
  topic?: string;
  'data.id'?: string;
};

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly paymentWebhookService: PaymentWebhookService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  /**
   * Public route called by Mercado Pago. Declared before `:orderId`
   * so "webhook" is not captured as an order id.
   */
  @Post('webhook')
  @HttpCode(200)
  @SkipThrottle()
  async webhook(
    @Body() body: WebhookBody,
    @Query() query: WebhookQuery,
    @Headers('x-signature') xSignature: string | string[] | undefined,
    @Headers('x-request-id') xRequestId: string | string[] | undefined,
  ) {
    const signedPaymentId = query['data.id'];

    this.verifyWebhookSignature(xSignature, xRequestId, signedPaymentId);

    const parsed = paymentWebhookSchema.safeParse({
      type: body?.type ?? query.type,
      topic: body?.topic ?? query.topic,
      // Use only the ID covered by Mercado Pago's signature.
      paymentId: signedPaymentId,
    });

    // Malformed notifications get 200 too, so Mercado Pago stops retrying.
    if (!parsed.success) return { received: true, result: 'ignored' };

    const result = await this.paymentWebhookService.handle(parsed.data);
    return { received: true, result };
  }

  @Post(':orderId')
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() user: JwtPayload,
    @Param('orderId', new ZodValidationPipe(createPaymentSchema))
    orderId: CreatePaymentDto,
  ) {
    return this.paymentsService.createPayment(orderId, user.sub);
  }

  private verifyWebhookSignature(
    xSignature: string | string[] | undefined,
    xRequestId: string | string[] | undefined,
    dataId: string | undefined,
  ): void {
    const secret = this.configService.get('MP_WEBHOOK_SECRET');

    if (!secret) {
      throw new ServiceUnavailableException(
        'Webhook de pagamento não está configurado.',
      );
    }

    try {
      WebhookSignatureValidator.validate({
        xSignature,
        xRequestId,
        dataId,
        secret,
        toleranceSeconds: 300,
      });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        throw new UnauthorizedException(
          'Assinatura do webhook inválida.',
        );
      }

      throw error;
    }
  }
}
