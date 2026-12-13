import { Controller, Get, Param, Query } from '@nestjs/common';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import {
  listProductsQuerySchema,
  productIdParamSchema,
  type ListProductsQueryDto,
} from './dto/list-products.dto.js';
import { ProductsService } from './products.service.js';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll(
    @Query(new ZodValidationPipe(listProductsQuerySchema))
    query: ListProductsQueryDto,
  ) {
    return this.productsService.findAll(query);
  }

  @Get(':id')
  findOne(
    @Param('id', new ZodValidationPipe(productIdParamSchema)) id: string,
  ) {
    return this.productsService.findById(id);
  }
}
