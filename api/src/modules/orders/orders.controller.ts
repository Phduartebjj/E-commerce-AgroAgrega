import { Body, Controller, Post, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import {
  createOrderSchema,
  type CreateOrderDto,
} from './dto/create-order.dto.js';
import {
  shippingQuoteSchema,
  type ShippingQuoteDto,
} from './dto/shipping-quote.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('shipping-quote')
  quoteShipping(
    @Body(new ZodValidationPipe(shippingQuoteSchema))
    dto: ShippingQuoteDto,
  ) {
    return this.ordersService.quoteShipping(dto);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createOrderSchema))
    dto: CreateOrderDto,
  ) {
    return this.ordersService.createOrder(user.sub, dto);
  }
}
