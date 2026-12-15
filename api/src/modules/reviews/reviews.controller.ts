import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '@common/interfaces/jwt-payload.interface.js';
import { ZodValidationPipe } from '@common/pipes/zod-validation.pipe.js';
import { productIdParamSchema } from '../products/dto/list-products.dto.js';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  type CreateReviewDto,
  type ListReviewsQueryDto,
} from './dto/create-review.dto.js';
import { ReviewsService } from './reviews.service.js';

@Controller('products/:productId/reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  findByProduct(
    @Param('productId', new ZodValidationPipe(productIdParamSchema))
    productId: string,
    @Query(new ZodValidationPipe(listReviewsQuerySchema))
    query: ListReviewsQueryDto,
  ) {
    return this.reviewsService.findByProduct(productId, query);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Param('productId', new ZodValidationPipe(productIdParamSchema))
    productId: string,
    @Body(new ZodValidationPipe(createReviewSchema)) dto: CreateReviewDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reviewsService.create(productId, user.sub, dto);
  }
}
