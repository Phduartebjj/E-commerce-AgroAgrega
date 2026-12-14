import {
  Controller,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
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
    @Param('orderId', new ZodValidationPipe(createPaymentSchema))
    dto: CreatePaymentDto,
  ) {
    return this.paymentsService.createPayment(dto);
  }
}
