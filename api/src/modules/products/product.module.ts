import { Module } from '@nestjs/common';
import { Product, ProductSchema } from './schemas/product.schema.js';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Product.name, schema: ProductSchema }]),
  ],
  exports: [MongooseModule],
})
export class ProductsModule {}
