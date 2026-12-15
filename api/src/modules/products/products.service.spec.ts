import { NotFoundException } from '@nestjs/common';
import { Types, type Model } from 'mongoose';
import {
  listProductsQuerySchema,
  productIdParamSchema,
} from './dto/list-products.dto.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductsService } from './products.service.js';
import type { Product } from './schemas/product.schema.js';

const objectId = new Types.ObjectId('665f1a2b3c4d5e6f7a8b9c0d');

const fakeDoc = {
  _id: objectId,
  __v: 0,
  title: 'Kit Estação Meteorológica Inteligente AgroSense Pro',
  description: 'Sistema completo com sensores de campo.',
  priceCents: 289990,
  category: 'Agricultura de Precisão',
  brand: 'AgroSense',
  images: ['assets/images/generated-products/product-001.webp'],
  stock: 15,
  rating: 4.9,
  reviewCount: 2,
  weeklySales: 38,
  originCep: '20211060',
  active: true,
};

function makeService(
  docs: unknown[] = [fakeDoc],
  total = docs.length,
  updateExists = true,
) {
  const execFind = vi.fn().mockResolvedValue(docs);
  const lean = vi.fn().mockReturnValue({ exec: execFind });
  const limit = vi.fn().mockReturnValue({ lean });
  const skip = vi.fn().mockReturnValue({ limit });
  const sort = vi.fn().mockReturnValue({ skip });
  const find = vi.fn().mockReturnValue({ sort });

  const execCount = vi.fn().mockResolvedValue(total);
  const countDocuments = vi.fn().mockReturnValue({ exec: execCount });

  const execFindOne = vi.fn().mockResolvedValue(docs[0] ?? null);
  const leanFindOne = vi.fn().mockReturnValue({ exec: execFindOne });
  const findOne = vi.fn().mockReturnValue({ lean: leanFindOne });

  const create = vi.fn().mockImplementation((dto) =>
    Promise.resolve({ ...dto, _id: objectId, __v: 0 }),
  );

  const execUpdate = vi.fn().mockResolvedValue(updateExists ? fakeDoc : null);
  const leanUpdate = vi.fn().mockReturnValue({ exec: execUpdate });
  const findOneAndUpdate = vi.fn().mockReturnValue({ lean: leanUpdate });

  const execDelete = vi.fn().mockResolvedValue({
    deletedCount: updateExists ? 1 : 0,
  });
  const deleteOne = vi.fn().mockReturnValue({ exec: execDelete });

  const model = {
    find,
    countDocuments,
    findOne,
    create,
    findOneAndUpdate,
    deleteOne,
  };

  const service = new ProductsService(model as unknown as Model<Product>);
  return {
    service,
    model,
    find,
    sort,
    skip,
    limit,
    countDocuments,
    findOne,
    create,
    findOneAndUpdate,
    deleteOne,
  };
}

describe('listProductsQuerySchema', () => {
  it('aplica defaults e converte query strings numéricas', () => {
    const parsed = listProductsQuerySchema.parse({
      page: '2',
      limit: '24',
      minPriceCents: '1000',
      maxPriceCents: '5000',
      brand: 'AgroSense,Biomatrix',
      category: 'Todos',
    });

    expect(parsed).toEqual({
      page: 2,
      limit: 24,
      minPriceCents: 1000,
      maxPriceCents: 5000,
      brand: ['AgroSense', 'Biomatrix'],
      category: undefined,
      sort: 'relevant',
    });
  });

  it('rejeita minPriceCents maior que maxPriceCents e categoria inválida', () => {
    expect(
      listProductsQuerySchema.safeParse({
        minPriceCents: '5000',
        maxPriceCents: '1000',
      }).success,
    ).toBe(false);

    expect(
      listProductsQuerySchema.safeParse({
        category: 'CategoriaInexistente',
      }).success,
    ).toBe(false);
  });

  it('valida ObjectId no param id', () => {
    expect(
      productIdParamSchema.safeParse('665f1a2b3c4d5e6f7a8b9c0d').success,
    ).toBe(true);
    expect(productIdParamSchema.safeParse('id-invalido').success).toBe(false);
  });
});

describe('ProductsService', () => {
  describe('findAll', () => {
    it('lista produtos ativos com ordenação padrão e mapeia _id para id', async () => {
      const { service, find, sort, skip, limit } = makeService([fakeDoc], 52);

      const result = await service.findAll({
        sort: 'relevant',
        page: 1,
        limit: 12,
      });

      expect(find).toHaveBeenCalledWith({ active: true });
      expect(sort).toHaveBeenCalledWith({
        weeklySales: -1,
        rating: -1,
        _id: 1,
      });
      expect(skip).toHaveBeenCalledWith(0);
      expect(limit).toHaveBeenCalledWith(12);
      expect(result).toEqual({
        items: [
          expect.objectContaining({
            id: '665f1a2b3c4d5e6f7a8b9c0d',
            title: fakeDoc.title,
            priceCents: 289990,
          }),
        ],
        total: 52,
        page: 1,
        limit: 12,
      });
      expect(result.items[0]).not.toHaveProperty('_id');
      expect(result.items[0]).not.toHaveProperty('__v');
    });

    it('aplica filtros de categoria, marca, preço, busca e ordenação price-asc', async () => {
      const { service, find, sort, skip, limit } = makeService([], 0);

      await service.findAll({
        category: 'Irrigação',
        brand: ['AgroSense', 'SafraMax'],
        minPriceCents: 1000,
        maxPriceCents: 9000,
        search: 'sensor (pro)',
        sort: 'price-asc',
        page: 3,
        limit: 5,
      });

      const filterArg = find.mock.calls[0][0];
      expect(filterArg.active).toBe(true);
      expect(filterArg.category).toBe('Irrigação');
      expect(filterArg.brand).toEqual({ $in: ['AgroSense', 'SafraMax'] });
      expect(filterArg.priceCents).toEqual({ $gte: 1000, $lte: 9000 });
      expect(filterArg.$text).toEqual({ $search: 'sensor (pro)' });
      expect(sort).toHaveBeenCalledWith({ priceCents: 1, _id: 1 });
      expect(skip).toHaveBeenCalledWith(10);
      expect(limit).toHaveBeenCalledWith(5);
    });
  });

  describe('findById', () => {
    it('retorna o produto mapeado quando encontrado', async () => {
      const { service, findOne } = makeService([fakeDoc]);

      const product = await service.findById('665f1a2b3c4d5e6f7a8b9c0d');

      expect(findOne).toHaveBeenCalledWith({
        _id: '665f1a2b3c4d5e6f7a8b9c0d',
        active: true,
      });
      expect(product.id).toBe('665f1a2b3c4d5e6f7a8b9c0d');
      expect(product).not.toHaveProperty('_id');
    });

    it('lança NotFoundException quando o produto não existe', async () => {
      const { service } = makeService([]);

      await expect(
        service.findById('665f1a2b3c4d5e6f7a8b9c0d'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('cria um produto com sellerId do token e mapeia _id para id', async () => {
      const { service, create } = makeService([fakeDoc]);

      const dto = {
        title: 'Novo Produto',
        description: 'Descrição do novo produto de teste.',
        priceCents: 4990,
        category: 'Insumos',
        originCep: '20211060',
        stock: 10,
      } as CreateProductDto;

      const product = await service.create(
        dto,
        '665f1a2b3c4d5e6f7a8b9c0d',
      );

      expect(create).toHaveBeenCalledWith({
        ...dto,
        sellerId: expect.any(Types.ObjectId),
      });
      expect(product.id).toBe('665f1a2b3c4d5e6f7a8b9c0d');
      expect(product.title).toBe('Novo Produto');
      expect(product.priceCents).toBe(4990);
      expect(product).not.toHaveProperty('_id');
    });
  });

  describe('update', () => {
    it('atualiza um produto existente e retorna os dados mapeados', async () => {
      const { service, findOneAndUpdate } = makeService([fakeDoc], 1, true);

      const dto = { priceCents: 5990 } as UpdateProductDto;

      const product = await service.update(
        '665f1a2b3c4d5e6f7a8b9c0d',
        dto,
      );

      expect(findOneAndUpdate).toHaveBeenCalledWith(
        { _id: '665f1a2b3c4d5e6f7a8b9c0d' },
        { $set: dto },
        { returnDocument: 'after' },
      );
      expect(product.id).toBe('665f1a2b3c4d5e6f7a8b9c0d');
      expect(product.priceCents).toBe(289990);
    });

    it('lança NotFoundException quando o produto não existe', async () => {
      const { service } = makeService([], 0, false);

      await expect(
        service.update('665f1a2b3c4d5e6f7a8b9c0d', { priceCents: 5990 }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('delete', () => {
    it('desativa um produto existente (soft delete)', async () => {
      const { service, findOneAndUpdate } = makeService([fakeDoc], 1, true);

      await service.delete('665f1a2b3c4d5e6f7a8b9c0d');

      expect(findOneAndUpdate).toHaveBeenCalledWith(
        { _id: '665f1a2b3c4d5e6f7a8b9c0d' },
        { $set: { active: false } },
        { returnDocument: 'after' },
      );
    });

    it('lança NotFoundException quando o produto não existe', async () => {
      const { service } = makeService([], 0, false);

      await expect(
        service.delete('665f1a2b3c4d5e6f7a8b9c0d'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
