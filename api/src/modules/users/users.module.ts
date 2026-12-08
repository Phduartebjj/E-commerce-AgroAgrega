import { Module } from '@nestjs/common';
import { User, UserSchema } from './schemas/user.schema.js';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersService } from './users.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  providers: [UsersService],
  exports: [MongooseModule, UsersService],
})
export class UsersModule {}
