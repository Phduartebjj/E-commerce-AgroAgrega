import { Module } from '@nestjs/common';
import { User, UserSchema } from './schemas/user.schema.js';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController } from './auth.controller.js'
import { AuthService } from './auth.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  exports: [MongooseModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class UsersModule {}
