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
  createQuestionSchema,
  listQuestionsQuerySchema,
  type CreateQuestionDto,
  type ListQuestionsQueryDto,
} from './dto/create-question.dto.js';
import { QuestionsService } from './questions.service.js';

@Controller('products/:productId/questions')
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Get()
  findByProduct(
    @Param('productId', new ZodValidationPipe(productIdParamSchema))
    productId: string,
    @Query(new ZodValidationPipe(listQuestionsQuerySchema))
    query: ListQuestionsQueryDto,
  ) {
    return this.questionsService.findByProduct(productId, query);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Param('productId', new ZodValidationPipe(productIdParamSchema))
    productId: string,
    @Body(new ZodValidationPipe(createQuestionSchema)) dto: CreateQuestionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.questionsService.create(productId, user.sub, dto);
  }
}
