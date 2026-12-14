import { Controller, Get, Query, UseGuards } from '@nestjs/common';

import { Roles } from '../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import {
  listAdminOrdersQuerySchema,
  type ListAdminOrdersQueryDto,
} from './dto/list-admin-orders.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  findAll(
    @Query(new ZodValidationPipe(listAdminOrdersQuerySchema))
    query: ListAdminOrdersQueryDto,
  ) {
    return this.ordersService.findAllAdminOrders(query);
  }
}
