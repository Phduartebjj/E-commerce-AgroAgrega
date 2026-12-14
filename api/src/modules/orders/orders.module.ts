import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CepLookupService } from '../../common/services/cep-lookup.service.js';
import { UsersModule } from '../users/users.module.js';
import { ProductsModule } from '../products/product.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';

import { Order, OrderSchema } from './schemas/order.schema.js';
import { ShippingCalculatorService } from './services/shipping-calculator.service.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Order.name, schema: OrderSchema }]),
    UsersModule,
    ProductsModule,
    CouponsModule,
  ],
  providers: [CepLookupService, ShippingCalculatorService, OrdersService],
  exports: [MongooseModule],
})
export class OrdersModule {}
