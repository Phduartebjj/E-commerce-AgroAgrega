import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { envSchema } from './config/env.js';
import { UsersModule } from './modules/users/users.module.js';
import { ProductsModule } from './modules/products/product.module.js';
import { CouponsModule } from './modules/coupons/coupons.module.js';
import { CartsModule } from './modules/carts/carts.module.js';
import { AuthModule } from '@modules/auth/auth.module.js';
import { OrdersModule } from '@modules/orders/orders.module.js';
import { QuestionsModule } from '@modules/questions/questions.module.js';
import { ReviewsModule } from '@modules/reviews/reviews.module.js';
import { PaymentsModule } from '@modules/payments/payments.module.js';

import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AssistantModule } from '@modules/assistant/assistant.module.js';
@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (cfg) => envSchema.parse(cfg),
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        uri: c.get('MONGODB_URI'),
      }),
    }),
    UsersModule,
    ProductsModule,
    CouponsModule,
    CartsModule,
    AuthModule,
    OrdersModule,
    ReviewsModule,
    QuestionsModule,
    PaymentsModule,
    AssistantModule
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
