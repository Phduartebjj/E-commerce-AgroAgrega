import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '@common/interfaces/jwt-payload.interface.js';
import { ZodValidationPipe } from '@common/pipes/zod-validation.pipe.js';
import { CouponsService } from './coupons.service.js';
import {
  validateCouponSchema,
  type ValidateCouponDto,
} from './dto/validate-coupon.dto.js';

@Controller('coupons')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Post('validate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Calcula o desconto sobre o carrinho salvo do usuário',
  })
  @ApiBody({
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['code'],
      properties: {
        code: {
          type: 'string',
          minLength: 1,
          maxLength: 40,
          example: 'AGRO20',
          description: 'Campanha ou campanha-AAAAMMDD (São Paulo)',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        success: true,
        data: { code: 'AGRO20', discountPercent: 20, discountCents: 5398 },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'VALIDATION_ERROR' })
  @ApiResponse({ status: 401, description: 'Login necessário' })
  @ApiResponse({ status: 403, description: 'COUPON_MEMBERS_ONLY' })
  @ApiResponse({ status: 404, description: 'COUPON_NOT_FOUND' })
  @ApiResponse({ status: 409, description: 'COUPON_ALREADY_USED' })
  @ApiResponse({ status: 422, description: 'COUPON_EXPIRED' })
  validate(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(validateCouponSchema)) dto: ValidateCouponDto,
  ) {
    return this.coupons.validate(dto.code, user.sub);
  }

  @Post('agro20/redeem')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Confirma o uso único do AGRO20 no checkout demonstrativo',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['code'],
      properties: { code: { type: 'string', example: 'AGRO20' } },
    },
  })
  @ApiResponse({ status: 200, description: 'Uso registrado na conta' })
  @ApiResponse({ status: 409, description: 'COUPON_ALREADY_USED' })
  redeemDemoAgro20(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(validateCouponSchema)) dto: ValidateCouponDto,
  ) {
    return this.coupons.redeemDemoAgro20(dto.code, user.sub);
  }
}
