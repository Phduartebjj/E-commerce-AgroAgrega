import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CouponsService } from './coupons.service.js';
import {
  validateCouponSchema,
  type ValidateCouponDto,
} from './dto/validate-coupon.dto.js';

@ApiTags('Cupons')
@ApiBearerAuth()
@Controller('coupons')
@UseGuards(JwtAuthGuard)
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Post('validate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Calcula o desconto sobre o carrinho salvo',
    description:
      'Aceita o código da campanha ou o sufixo -AAAAMMDD do dia atual em America/Sao_Paulo.',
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
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Prévia do desconto em centavos',
    schema: {
      example: {
        success: true,
        data: { code: 'AGRO20', discountPercent: 20, discountCents: 5398 },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_ERROR — corpo inválido',
  })
  @ApiResponse({ status: 401, description: 'Token ausente ou inválido' })
  @ApiResponse({
    status: 403,
    description: 'COUPON_MEMBERS_ONLY — exige Agro+ ativo',
  })
  @ApiResponse({
    status: 404,
    description: 'COUPON_NOT_FOUND — inexistente, inativo ou de outro dia',
  })
  @ApiResponse({
    status: 422,
    description: 'COUPON_EXPIRED — fora da validade',
  })
  validate(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(validateCouponSchema)) dto: ValidateCouponDto,
  ) {
    return this.coupons.validateCoupon(dto.code, user.sub);
  }
}
