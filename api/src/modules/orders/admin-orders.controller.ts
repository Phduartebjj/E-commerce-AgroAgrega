import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';

import { Roles } from '../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import {
  listAdminOrdersQuerySchema,
  type ListAdminOrdersQueryDto,
} from './dto/list-admin-orders.dto.js';
import { OrdersService } from './orders.service.js';
import { orderIdParamSchema } from './dto/order-id-param.dto.js';
import {
  updateAdminOrderStatusSchema,
  type UpdateAdminOrderStatusDto,
} from './dto/update-admin-order-status.dto.js';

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

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  updateStatus(
    @Param('id', new ZodValidationPipe(orderIdParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateAdminOrderStatusSchema))
    dto: UpdateAdminOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, dto.status);
  }
}
