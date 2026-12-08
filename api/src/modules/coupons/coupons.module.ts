import { Module } from '@nestjs/common';
import { Coupon, CouponSchema } from './schemas/coupon.schema.js';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Coupon.name, schema: CouponSchema }]),
  ],
  exports: [MongooseModule],
})
export class CouponsModule {}
