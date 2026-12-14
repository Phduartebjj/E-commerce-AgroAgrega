import { Body, Controller, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '@common/interfaces/jwt-payload.interface.js';
import { ZodValidationPipe } from '@common/pipes/zod-validation.pipe.js';
import {
  updateMyProfileSchema,
  type UpdateMyProfileDto,
} from './dto/update-my-profile.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  updateMyProfile(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(updateMyProfileSchema)) dto: UpdateMyProfileDto,
  ) {
    return this.usersService.updateMyProfile(user.sub, dto);
  }
}
