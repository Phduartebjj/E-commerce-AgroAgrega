import {
  Controller,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface.js';
import { PaymentsService } from './payments.service.js';
import {
  createPaymentSchema,
  type CreatePaymentDto,
} from './dto/create-payment.dto.js';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post(':orderId')
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() user: JwtPayload,
    @Param('orderId', new ZodValidationPipe(createPaymentSchema))
    orderId: CreatePaymentDto,
  ) {
    return this.paymentsService.createPayment(orderId, user.sub);
  }
}
