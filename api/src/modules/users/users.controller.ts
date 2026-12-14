import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import type { JwtPayload } from '@common/interfaces/jwt-payload.interface.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { productIdParamSchema } from '../products/dto/list-products.dto.js';
import {
  createAddressSchema,
  updateAddressSchema,
  type CreateAddressDto,
  type UpdateAddressDto,
} from './dto/address.dto.js';
import { updateAvatarSchema, type UpdateAvatarDto } from './dto/avatar.dto.js';
import { UsersService } from './users.service.js';

const productIdPipe = new ZodValidationPipe(productIdParamSchema);

@Controller('users/me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('avatar')
  getAvatar(@CurrentUser() user: JwtPayload) {
    return this.usersService.getAvatar(user.sub);
  }

  @Patch('avatar')
  updateAvatar(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(updateAvatarSchema)) dto: UpdateAvatarDto,
  ) {
    return this.usersService.updateAvatar(user.sub, dto);
  }

  @Get('favorites')
  listFavorites(@CurrentUser() user: JwtPayload) {
    return this.usersService.listFavorites(user.sub);
  }

  @Post('favorites/:productId')
  addFavorite(
    @CurrentUser() user: JwtPayload,
    @Param('productId', productIdPipe) productId: string,
  ) {
    return this.usersService.updateFavorite(user.sub, productId, true);
  }

  @Delete('favorites/:productId')
  removeFavorite(
    @CurrentUser() user: JwtPayload,
    @Param('productId', productIdPipe) productId: string,
  ) {
    return this.usersService.updateFavorite(user.sub, productId, false);
  }

  @Get('addresses')
  listAddresses(@CurrentUser() user: JwtPayload) {
    return this.usersService.listAddresses(user.sub);
  }

  @Post('addresses')
  createAddress(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createAddressSchema)) dto: CreateAddressDto,
  ) {
    return this.usersService.createAddress(user.sub, dto);
  }

  @Patch('addresses/:addressId')
  updateAddress(
    @CurrentUser() user: JwtPayload,
    @Param('addressId') addressId: string,
    @Body(new ZodValidationPipe(updateAddressSchema)) dto: UpdateAddressDto,
  ) {
    return this.usersService.updateAddress(user.sub, addressId, dto);
  }

  @Delete('addresses/:addressId')
  deleteAddress(
    @CurrentUser() user: JwtPayload,
    @Param('addressId') addressId: string,
  ) {
    return this.usersService.deleteAddress(user.sub, addressId);
  }
}
