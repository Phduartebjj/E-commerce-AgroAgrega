import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types, type Model } from 'mongoose';
import type { ProductsService } from '../products/products.service.js';
import { createAddressSchema } from './dto/address.dto.js';
import { User } from './schemas/user.schema.js';
import { UsersService } from './users.service.js';

const userId = '665f12345678901234567890';
const addressId = '665f12345678901234567891';
const productId = '665f12345678901234567892';
const address = createAddressSchema.parse({
  fullName: 'Cliente',
  cep: '12345-678',
  address: 'Rua A',
  number: '10',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'sp',
});

const query = (result: unknown) => ({
  select: vi.fn().mockReturnValue({
    exec: vi.fn().mockResolvedValue(result),
  }),
});

const makeService = () => {
  const userModel = {
    findById: vi.fn(),
    findOneAndUpdate: vi.fn(),
    exists: vi.fn(),
  };
  const productsService = { findById: vi.fn() };
  const service = new UsersService(
    userModel as unknown as Model<User>,
    productsService as unknown as ProductsService,
  );
  return { service, userModel, productsService };
};

describe('UsersService favorites', () => {
  const favoritesQuery = (result: unknown) => {
    const populate = vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue(result),
    });
    return { select: () => ({ lean: () => ({ populate }) }), populate };
  };

  it('lists active products for the authenticated user', async () => {
    const { service, userModel } = makeService();
    const products = favoritesQuery({
      favorites: [{ _id: productId, title: 'Enxada' }],
    });
    userModel.findById.mockReturnValue(products);

    await expect(service.listFavorites(userId)).resolves.toEqual([
      { id: productId, title: 'Enxada' },
    ]);
    expect(userModel.findById).toHaveBeenCalledWith(userId);
    expect(products.populate).toHaveBeenCalledWith({
      path: 'favorites',
      match: { active: true },
    });
  });

  it.each([
    [true, '$addToSet'],
    [false, '$pull'],
  ] as const)(
    'updates favorites atomically (add = %s)',
    async (add, operator) => {
      const { service, userModel, productsService } = makeService();
      userModel.findOneAndUpdate.mockReturnValue(
        favoritesQuery({ favorites: [] }),
      );

      await service.updateFavorite(userId, productId, add);
      expect(productsService.findById.mock.calls).toEqual(
        add ? [[productId]] : [],
      );
      expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: userId },
        { [operator]: { favorites: productId } },
        { returnDocument: 'after' },
      );
    },
  );

  it('mantém os favoritos vinculados ao usuário autenticado', async () => {
    const userAId = new Types.ObjectId().toString();
    const userBId = new Types.ObjectId().toString();

    expect(userAId).not.toBe(userBId);

    const { service, userModel, productsService } = makeService();

    userModel.findOneAndUpdate.mockReturnValue(
      favoritesQuery({ favorites: [] }),
    );

    await service.updateFavorite(userBId, productId, true);

    expect(productsService.findById).toHaveBeenCalledWith(productId);
    expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userBId },
      { $addToSet: { favorites: productId } },
      { returnDocument: 'after' },
    );
  });
  it('rejects a missing or inactive product before adding it', async () => {
    const { service, userModel, productsService } = makeService();
    productsService.findById.mockRejectedValue(new NotFoundException());

    await expect(
      service.updateFavorite(userId, productId, true),
    ).rejects.toThrow(NotFoundException);
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe('UsersService addresses', () => {
  it('lists addresses by the authenticated user id', async () => {
    const { service, userModel } = makeService();
    userModel.findById.mockReturnValue(query({ addresses: [] }));

    await expect(service.listAddresses(userId)).resolves.toEqual([]);
    expect(userModel.findById).toHaveBeenCalledWith(userId);
  });

  it('atomically enforces the limit and stores CEP without a hyphen', async () => {
    const { service, userModel } = makeService();
    const savedAddress = {
      ...address,
      _id: { toString: () => addressId },
      cep: '12345678',
      state: 'SP',
    };
    userModel.findOneAndUpdate.mockReturnValue(
      query({ addresses: [savedAddress] }),
    );

    const result = await service.createAddress(userId, address);

    expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userId, 'addresses.4': { $exists: false } },
      { $push: { addresses: { ...address, cep: '12345678', state: 'SP' } } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(result.id).toBe(addressId);
    expect(result.cep).toBe('12345678');
  });

  it('rejects a sixth address', async () => {
    const { service, userModel } = makeService();
    userModel.findOneAndUpdate.mockReturnValue(query(null));
    userModel.exists.mockResolvedValue({ _id: userId });

    await expect(service.createAddress(userId, address)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('retorna 404 quando usuário B tenta atualizar endereço de A', async () => {
    const userAId = new Types.ObjectId().toString();
    const userBId = new Types.ObjectId().toString();

    expect(userAId).not.toBe(userBId);

    const { service, userModel } = makeService();
    userModel.findOneAndUpdate.mockReturnValue(query(null));

    await expect(
      service.updateAddress(userBId, addressId, { city: 'Campinas' }),
    ).rejects.toThrow(NotFoundException);

    expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userBId, 'addresses._id': addressId },
      { $set: { 'addresses.$.city': 'Campinas' } },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('retorna 404 quando usuário B tenta excluir endereço de A', async () => {
    const userAId = new Types.ObjectId().toString();
    const userBId = new Types.ObjectId().toString();

    expect(userAId).not.toBe(userBId);

    const { service, userModel } = makeService();
    userModel.findOneAndUpdate.mockReturnValue(query(null));

    await expect(service.deleteAddress(userBId, addressId)).rejects.toThrow(
      NotFoundException,
    );

    expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userBId, 'addresses._id': addressId },
      { $pull: { addresses: { _id: addressId } } },
      { returnDocument: 'after' },
    );
  });
});
