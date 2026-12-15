import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User } from '../users/schemas/user.schema.js';
import { Product } from '../products/schemas/product.schema.js';
import { ProductsService } from '../products/products.service.js';
import type {
  CreateReviewDto,
  ListReviewsQueryDto,
} from './dto/create-review.dto.js';
import { Review } from './schemas/review.schema.js';

type ReviewRecord = Review & {
  _id: Types.ObjectId;
  createdAt: Date;
};

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

function toReviewResponse(review: ReviewRecord) {
  return {
    id: review._id.toString(),
    authorName: review.authorName,
    stars: review.stars,
    text: review.text,
    createdAt: review.createdAt,
  };
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name)
    private readonly reviewModel: Model<Review>,
    @InjectModel(Product.name)
    private readonly productModel: Model<Product>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    private readonly productsService: ProductsService,
  ) {}

  async findByProduct(productId: string, query: ListReviewsQueryDto) {
    await this.productsService.findById(productId);
    const filter = { productId: new Types.ObjectId(productId) };
    const skip = (query.page - 1) * query.limit;

    const [reviews, total, ratingGroups] = await Promise.all([
      this.reviewModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean<ReviewRecord[]>()
        .exec(),
      this.reviewModel.countDocuments(filter).exec(),
      this.reviewModel
        .aggregate<{ _id: number; count: number }>([
          { $match: filter },
          { $group: { _id: '$stars', count: { $sum: 1 } } },
        ])
        .exec(),
    ]);

    return {
      items: reviews.map(toReviewResponse),
      total,
      page: query.page,
      limit: query.limit,
      ratingDistribution: ratingGroups.map(({ _id, count }) => ({
        stars: _id,
        count,
      })),
    };
  }

  async create(productId: string, userId: string, dto: CreateReviewDto) {
    await this.productsService.findById(productId);
    const user = await this.userModel
      .findById(userId)
      .select('name')
      .lean<{ name: string } | null>()
      .exec();

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    let review: ReviewRecord;
    try {
      review = (await this.reviewModel.create({
        productId: new Types.ObjectId(productId),
        userId: new Types.ObjectId(userId),
        authorName: user.name,
        stars: dto.stars,
        text: dto.text,
      })) as ReviewRecord;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('Você já avaliou este produto.');
      }
      throw error;
    }

    const [summary] = await this.reviewModel
      .aggregate<{ average: number; count: number }>([
        { $match: { productId: new Types.ObjectId(productId) } },
        {
          $group: {
            _id: null,
            average: { $avg: '$stars' },
            count: { $sum: 1 },
          },
        },
      ])
      .exec();

    if (!summary) {
      throw new NotFoundException('A avaliação não pôde ser contabilizada.');
    }

    const rating = Number(summary.average.toFixed(1));
    const updatedProduct = await this.productModel
      .findByIdAndUpdate(
        productId,
        { $set: { rating, reviewCount: summary.count } },
        { new: true },
      )
      .select('rating reviewCount')
      .lean<{ rating: number; reviewCount: number } | null>()
      .exec();

    if (!updatedProduct) {
      throw new NotFoundException('Produto não encontrado.');
    }

    return {
      review: toReviewResponse(review),
      product: {
        rating: updatedProduct.rating,
        reviewCount: updatedProduct.reviewCount,
      },
    };
  }
}
