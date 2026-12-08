import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, HydratedDocument, Model, Types } from 'mongoose';
import { UsersService } from '../users/users.service.js';
import { STORAGE_ORIGIN_CEP } from './constants.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { Product } from './schemas/product.schema.js';

export type ProductResponse = Omit<Product, 'sellerId'> & {
  id: string;
  sellerId: string;
};

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    @InjectConnection() private readonly connection: Connection,
    private readonly usersService: UsersService,
  ) {}

  async create(product: CreateProductDto): Promise<ProductResponse> {
    const sellerId = await this.usersService.findStoreSellerId();
    const createdProduct = await this.productModel.create({
      ...product,
      images: product.images ?? [],
      sellerId,
      originCep: STORAGE_ORIGIN_CEP,
    });

    return this.toResponse(createdProduct);
  }

  async update(
    id: string,
    changes: UpdateProductDto,
  ): Promise<ProductResponse> {
    const product = await this.productModel
      .findByIdAndUpdate(
        id,
        { $set: changes },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .exec();

    if (!product) throw new NotFoundException('Produto não encontrado');
    return this.toResponse(product);
  }

  async delete(id: string): Promise<{ id: string }> {
    const session = await this.connection.startSession();
    let deletedId: Types.ObjectId | undefined;

    try {
      await session.withTransaction(async () => {
        const product = await this.productModel
          .findByIdAndDelete(id, { session })
          .exec();

        if (!product) throw new NotFoundException('Produto não encontrado');

        await this.usersService.removeProductFromFavorites(
          product._id,
          session,
        );
        deletedId = product._id;
      });
    } finally {
      await session.endSession();
    }

    if (!deletedId) throw new NotFoundException('Produto não encontrado');
    return { id: deletedId.toString() };
  }

  private toResponse(product: HydratedDocument<Product>): ProductResponse {
    const { _id, __v: _version, ...fields } = product.toObject();
    return {
      ...fields,
      id: _id.toString(),
      sellerId: fields.sellerId.toString(),
    };
  }
}
