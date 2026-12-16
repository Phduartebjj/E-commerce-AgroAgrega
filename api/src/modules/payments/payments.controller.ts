import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface.js';
import { PaymentsService } from './payments.service.js';
import { PaymentWebhookService } from './payment-webhook.service.js';
import {
  createPaymentSchema,
  type CreatePaymentDto,
} from './dto/create-payment.dto.js';
import { paymentWebhookSchema } from './dto/payment-webhook.dto.js';

type WebhookBody = { type?: string; topic?: string; data?: { id?: unknown } };
type WebhookQuery = {
  type?: string;
  topic?: string;
  id?: string;
  'data.id'?: string;
};

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly paymentWebhookService: PaymentWebhookService,
  ) {}

  /**
   * Public route called by Mercado Pago. Declared before `:orderId`
   * so "webhook" is not captured as an order id.
   */
  @Post('webhook')
  @HttpCode(200)
  @SkipThrottle()
  async webhook(@Body() body: WebhookBody, @Query() query: WebhookQuery) {
    this.verifyWebhookSignature();
    const parsed = paymentWebhookSchema.safeParse({
      type: body?.type ?? query.type,
      topic: body?.topic ?? query.topic,
      paymentId: body?.data?.id ?? query['data.id'] ?? query.id,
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

  /**
   * T35 (#83): validate the `x-signature` header with the webhook secret.
   * Single place to plug it in; today the body is not trusted anyway,
   * because the service re-fetches the payment from Mercado Pago.
   */
  private verifyWebhookSignature(): void {}
}
