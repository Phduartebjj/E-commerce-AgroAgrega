import { NotFoundException } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { UsersService } from '../users/users.service.js';
import { createProductSchema } from './dto/create-product.dto.js';
import { Product } from './schemas/product.schema.js';
import { ProductsService } from './products.service.js';

describe('ProductsService', () => {
  const productId = new Types.ObjectId();
  const sellerId = new Types.ObjectId();
  const session = {
    withTransaction: vi.fn(async (operation: () => Promise<void>) =>
      operation(),
    ),
    endSession: vi.fn(),
  };
  const productDocument = {
    _id: productId,
    __v: 0,
    title: 'Sementes de milho',
    description: 'Sementes selecionadas para plantio de milho.',
    priceCents: 18990,
    category: 'Insumos',
    stock: 50,
    sellerId,
    originCep: '20211060',
    images: [],
    toObject: vi.fn(() => ({
      _id: productId,
      __v: 0,
      title: 'Sementes de milho',
      description: 'Sementes selecionadas para plantio de milho.',
      priceCents: 18990,
      category: 'Insumos',
      stock: 50,
      sellerId,
      originCep: '20211060',
      images: [],
    })),
  };
  const productModel = {
    create: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    findByIdAndDelete: vi.fn(),
  };
  const usersService = {
    findStoreSellerId: vi.fn(),
    removeProductFromFavorites: vi.fn(),
  };
  const connection = { startSession: vi.fn() };
  let service: ProductsService;

  beforeEach(async () => {
    vi.clearAllMocks();
    usersService.findStoreSellerId.mockResolvedValue(sellerId);
    connection.startSession.mockResolvedValue(session);

    const moduleRef = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: getModelToken(Product.name), useValue: productModel },
        { provide: UsersService, useValue: usersService },
        { provide: getConnectionToken(), useValue: connection },
      ],
    }).compile();

    service = moduleRef.get(ProductsService);
  });

  it('creates a product with the seller and location resolved on the server', async () => {
    productModel.create.mockResolvedValue(productDocument);
    const body = createProductSchema.parse({
      title: 'Sementes de milho',
      description: 'Sementes selecionadas para plantio de milho.',
      priceCents: 18990,
      category: 'Insumos',
    });

    const result = await service.create(body);

    expect(productModel.create).toHaveBeenCalledWith({
      ...body,
      images: [],
      sellerId,
      originCep: '20211060',
    });
    expect(result.id).toBe(productId.toString());
    expect(result.sellerId).toBe(sellerId.toString());
  });

  it('updates only the supplied fields and returns 404 for a missing product', async () => {
    productModel.findByIdAndUpdate.mockReturnValue({
      exec: vi
        .fn()
        .mockResolvedValueOnce(productDocument)
        .mockResolvedValueOnce(null),
    });

    const result = await service.update(productId.toString(), {
      priceCents: 19990,
    });

    expect(productModel.findByIdAndUpdate).toHaveBeenNthCalledWith(
      1,
      productId.toString(),
      { $set: { priceCents: 19990 } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(result.id).toBe(productId.toString());
    await expect(
      service.update(productId.toString(), { priceCents: 19990 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deletes the product and its favorites in one transaction', async () => {
    productModel.findByIdAndDelete.mockReturnValue({
      exec: vi.fn().mockResolvedValue(productDocument),
    });

    const result = await service.delete(productId.toString());

    expect(usersService.removeProductFromFavorites).toHaveBeenCalledWith(
      productId,
      session,
    );
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
    expect(result).toEqual({ id: productId.toString() });
  });
});
