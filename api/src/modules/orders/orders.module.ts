import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CepLookupService } from '../../common/services/cep-lookup.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { ProductsModule } from '../products/product.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';

import { Order, OrderSchema } from './schemas/order.schema.js';
import { ShippingCalculatorService } from './services/shipping-calculator.service.js';
import { OrdersService } from './orders.service.js';
import { OrdersController } from './orders.controller.js';
import { AdminOrdersController } from './admin-orders.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Order.name, schema: OrderSchema }]),
    AuthModule,
    UsersModule,
    ProductsModule,
    CouponsModule,
  ],
  controllers: [OrdersController, AdminOrdersController],
  providers: [
    CepLookupService,
    ShippingCalculatorService,
    JwtAuthGuard,
    RolesGuard,
    OrdersService,
  ],
  exports: [MongooseModule, OrdersService],
})
export class OrdersModule {}
