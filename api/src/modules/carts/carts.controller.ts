import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '@common/interfaces/jwt-payload.interface.js';
import { ZodValidationPipe } from '@common/pipes/zod-validation.pipe.js';
import { CartsService } from './carts.service.js';
import { cartSchema, type CartDto } from './dto/cart.dto.js';

@Controller('cart')
@UseGuards(JwtAuthGuard)
export class CartsController {
  constructor(private readonly carts: CartsService) {}

  @Get()
  get(@CurrentUser() user: JwtPayload) {
    return this.carts.get(user.sub);
  }

  @Put()
  replace(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(cartSchema)) dto: CartDto,
  ) {
    return this.carts.replace(user.sub, dto.items);
  }

  @Post('merge')
  @HttpCode(HttpStatus.OK)
  merge(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(cartSchema)) dto: CartDto,
  ) {
    return this.carts.merge(user.sub, dto.items);
  }
}
