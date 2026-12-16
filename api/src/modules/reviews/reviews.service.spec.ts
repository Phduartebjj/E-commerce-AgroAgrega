import { ConflictException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { ProductsService } from '../products/products.service.js';
import type { Product } from '../products/schemas/product.schema.js';
import type { User } from '../users/schemas/user.schema.js';
import { ReviewsService } from './reviews.service.js';
import type { Review } from './schemas/review.schema.js';

const productId = '665f1a2b3c4d5e6f7a8b9c0d';
const userId = '665f1a2b3c4d5e6f7a8b9c0e';
const createdReview = {
  _id: { toString: () => '665f1a2b3c4d5e6f7a8b9c0f' },
  authorName: 'Maria Silva',
  email: 'usuario@example.test',
  cpf: '00000000000',
  stars: 5,
  text: 'Atendeu muito bem ao que eu precisava.',
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
};

function makeService() {
  const findExec = vi.fn().mockResolvedValue([createdReview]);
  const findLean = vi.fn().mockReturnValue({ exec: findExec });
  const findLimit = vi.fn().mockReturnValue({ lean: findLean });
  const findSkip = vi.fn().mockReturnValue({ limit: findLimit });
  const findSort = vi.fn().mockReturnValue({ skip: findSkip });
  const find = vi.fn().mockReturnValue({ sort: findSort });
  const countExec = vi.fn().mockResolvedValue(1);
  const countDocuments = vi.fn().mockReturnValue({ exec: countExec });
  const aggregateExec = vi.fn().mockResolvedValue([{ _id: 5, count: 1 }]);
  const aggregate = vi.fn().mockReturnValue({ exec: aggregateExec });
  const create = vi.fn().mockResolvedValue(createdReview);

  const userExec = vi.fn().mockResolvedValue({ name: 'Maria Silva' });
  const userLean = vi.fn().mockReturnValue({ exec: userExec });
  const userSelect = vi.fn().mockReturnValue({ lean: userLean });
  const userFindById = vi.fn().mockReturnValue({ select: userSelect });

  const productExec = vi.fn().mockResolvedValue({ rating: 5, reviewCount: 1 });
  const productLean = vi.fn().mockReturnValue({ exec: productExec });
  const productSelect = vi.fn().mockReturnValue({ lean: productLean });
  const findByIdAndUpdate = vi.fn().mockReturnValue({ select: productSelect });

  const reviewModel = { find, countDocuments, aggregate, create };
  const productModel = { findByIdAndUpdate };
  const userModel = { findById: userFindById };
  const productsService = { findById: vi.fn().mockResolvedValue({ id: productId }) };

  return {
    service: new ReviewsService(
      reviewModel as unknown as Model<Review>,
      productModel as unknown as Model<Product>,
      userModel as unknown as Model<User>,
      productsService as unknown as ProductsService,
    ),
    reviewModel,
    productModel,
    aggregateExec,
    create,
  };
}

describe('ReviewsService', () => {
  it('lista avaliações paginadas e inclui a distribuição por estrelas', async () => {
    const { service, reviewModel } = makeService();

    const result = await service.findByProduct(productId, { page: 2, limit: 10 });

    expect(reviewModel.find).toHaveBeenCalledWith({
      productId: expect.objectContaining({ _bsontype: 'ObjectId' }),
    });
    expect(result).toEqual({
      items: [
        {
          id: '665f1a2b3c4d5e6f7a8b9c0f',
          authorName: 'Maria Silva',
          stars: 5,
          text: 'Atendeu muito bem ao que eu precisava.',
          createdAt: createdReview.createdAt,
        },
      ],
      total: 1,
      page: 2,
      limit: 10,
      ratingDistribution: [{ stars: 5, count: 1 }],
    });
  });

  it('cria avaliação com o nome do usuário e recalcula a nota média do produto', async () => {
    const { service, create, aggregateExec, productModel } = makeService();
    aggregateExec.mockResolvedValue([{ _id: null, average: 5, count: 1 }]);

    const result = await service.create(productId, userId, {
      stars: 5,
      text: 'Atendeu muito bem ao que eu precisava.',
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        authorName: 'Maria Silva',
        stars: 5,
        productId: expect.objectContaining({ _bsontype: 'ObjectId' }),
        userId: expect.objectContaining({ _bsontype: 'ObjectId' }),
      }),
    );
    expect(aggregateExec).toHaveBeenCalled();
    expect(productModel.findByIdAndUpdate).toHaveBeenCalledWith(
      productId,
      { $set: { rating: 5, reviewCount: 1 } },
      { new: true },
    );
    expect(result).toEqual({
      review: {
        id: '665f1a2b3c4d5e6f7a8b9c0f',
        authorName: 'Maria Silva',
        stars: 5,
        text: 'Atendeu muito bem ao que eu precisava.',
        createdAt: createdReview.createdAt,
      },
      product: { rating: 5, reviewCount: 1 },
    });
  });

  it('rejeita uma segunda avaliação do mesmo usuário para o mesmo produto', async () => {
    const { service, create } = makeService();
    create.mockRejectedValue({ code: 11000 });

    await expect(
      service.create(productId, userId, {
        stars: 5,
        text: 'Atendeu muito bem ao que eu precisava.',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
