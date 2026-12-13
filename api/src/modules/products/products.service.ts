import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, SortOrder, Types } from 'mongoose';
import { Product } from './schemas/product.schema.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';
import type {
  ListProductsQueryDto,
  ProductSortOption,
} from './dto/list-products.dto.js';

type LeanProduct = Product & {
  _id: Types.ObjectId;
  __v?: number;
};

const SORT_MAP: Record<ProductSortOption, Record<string, SortOrder>> = {
  relevant: { weeklySales: -1, rating: -1, _id: 1 },
  'price-asc': { priceCents: 1, _id: 1 },
  'price-desc': { priceCents: -1, _id: 1 },
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toProductResponse(doc: LeanProduct) {
  const { _id, __v, ...rest } = doc;
  return {
    id: _id.toString(),
    ...rest,
  };
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<Product>,
  ) {}

  /**
   * Cria um novo produto no catálogo.
   * O sellerId vem do token do usuário autenticado (ADMIN).
   */
  async create(dto: CreateProductDto, sellerId: string) {
    const saved = await this.productModel.create({
      ...dto,
      sellerId: new Types.ObjectId(sellerId),
    });
    return toProductResponse(saved.toObject ? saved.toObject() : saved);
  }

  /**
   * Atualiza parcialmente um produto existente.
   * Lança NotFoundException se o produto não existir.
   */
  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.productModel
      .findOne({ _id: id })
      .lean<LeanProduct | null>()
      .exec();

    if (!existing) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Produto não encontrado.',
      });
    }

    const updated = await this.productModel
      .findOneAndUpdate({ _id: id }, { $set: dto }, { new: true })
      .lean<LeanProduct | null>()
      .exec();

    if (!updated) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Produto não encontrado.',
      });
    }

    return toProductResponse(updated);
  }

  /**
   * Exclui um produto pelo ObjectId.
   * Lança NotFoundException se o produto não existir.
   */
  async delete(id: string) {
    const result = await this.productModel.deleteOne({ _id: id }).exec();

    if (result.deletedCount === 0) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Produto não encontrado.',
      });
    }
  }

  /**
   * Lista produtos ativos aplicando filtros, ordenação e paginação.
   */
  async findAll(query: ListProductsQueryDto) {
    const filter: Record<string, unknown> = { active: true };

    if (query.category) {
      filter.category = query.category;
    }

    if (query.brand?.length) {
      filter.brand = { $in: query.brand };
    }

    if (
      query.minPriceCents !== undefined ||
      query.maxPriceCents !== undefined
    ) {
      const priceFilter: Record<string, number> = {};
      if (query.minPriceCents !== undefined) {
        priceFilter.$gte = query.minPriceCents;
      }
      if (query.maxPriceCents !== undefined) {
        priceFilter.$lte = query.maxPriceCents;
      }
      filter.priceCents = priceFilter;
    }

    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [
        { title: pattern },
        { description: pattern },
        { category: pattern },
        { brand: pattern },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const sort = SORT_MAP[query.sort];

    const [docs, total] = await Promise.all([
      this.productModel
        .find(filter)
        .sort(sort)
        .skip(skip)
        .limit(query.limit)
        .lean<LeanProduct[]>()
        .exec(),
      this.productModel.countDocuments(filter).exec(),
    ]);

    return {
      items: docs.map(toProductResponse),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /**
   * Retorna os detalhes de um produto ativo pelo ObjectId.
   */
  async findById(id: string) {
    const doc = await this.productModel
      .findOne({ _id: id, active: true })
      .lean<LeanProduct | null>()
      .exec();

    if (!doc) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Produto não encontrado.',
      });
    }

    return toProductResponse(doc);
  }
}
