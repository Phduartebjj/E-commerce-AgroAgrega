import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { Order, OrderSchema } from '../orders/schemas/order.schema.js';
import { PaymentsController } from './payments.controller.js';
import { OrdersModule } from '../orders/orders.module.js';
import { PaymentsService } from './payments.service.js';
import { PaymentWebhookService } from './payment-webhook.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Order.name, schema: OrderSchema }]),
    OrdersModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentWebhookService, JwtAuthGuard],
  exports: [PaymentsService],
})
export class PaymentsModule {}
