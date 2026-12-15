import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';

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
import { orderIdParamSchema } from './dto/order-id-param.dto.js';
import { OrdersService } from './orders.service.js';
import { Throttle } from '@nestjs/throttler';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('shipping-quote')
  quoteShipping(
    @Body(new ZodValidationPipe(shippingQuoteSchema))
    dto: ShippingQuoteDto,
  ) {
    return this.ordersService.quoteShipping(dto);
  }
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createOrderSchema))
    dto: CreateOrderDto,
  ) {
    return this.ordersService.createOrder(user.sub, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findMyOrders(@CurrentUser() user: JwtPayload) {
    return this.ordersService.findMyOrders(user.sub);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findMyOrderById(
    @CurrentUser() user: JwtPayload,
    @Param('id', new ZodValidationPipe(orderIdParamSchema)) id: string,
  ) {
    return this.ordersService.findMyOrderById(user.sub, id);
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard)
  cancelOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id', new ZodValidationPipe(orderIdParamSchema)) id: string,
  ) {
    return this.ordersService.cancelOrder(user.sub, id);
  }
}
