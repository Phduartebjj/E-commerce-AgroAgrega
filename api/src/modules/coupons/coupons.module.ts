import { Module } from '@nestjs/common';
import { Coupon, CouponSchema } from './schemas/coupon.schema.js';
import { MongooseModule } from '@nestjs/mongoose';

import { CartsModule } from '../carts/carts.module.js';
import { UsersModule } from '../users/users.module.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { CouponsController } from './coupons.controller.js';
import { CouponsService } from './coupons.service.js';

@Module({
  imports: [
    CartsModule,
    UsersModule,
    MongooseModule.forFeature([{ name: Coupon.name, schema: CouponSchema }]),
  ],
  controllers: [CouponsController],
  providers: [CouponsService, JwtAuthGuard],
  exports: [MongooseModule, CouponsService],
})
export class CouponsModule {}
