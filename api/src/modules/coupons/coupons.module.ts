import { Module } from '@nestjs/common';
import { Coupon, CouponSchema } from './schemas/coupon.schema.js';
import { MongooseModule } from '@nestjs/mongoose';

import { CartsModule } from '../carts/carts.module.js';
import { UsersModule } from '../users/users.module.js';
import { Order, OrderSchema } from '../orders/schemas/order.schema.js';
import { CouponsService } from './coupons.service.js';
import { CouponsController } from './coupons.controller.js';

@Module({
  imports: [
    CartsModule,
    UsersModule,
    MongooseModule.forFeature([
      { name: Coupon.name, schema: CouponSchema },
      { name: Order.name, schema: OrderSchema },
    ]),
  ],
  controllers: [CouponsController],
  providers: [CouponsService],
  exports: [MongooseModule, CouponsService],
})
export class CouponsModule {}
