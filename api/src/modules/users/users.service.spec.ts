import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Model } from 'mongoose';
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

describe('UsersService.activateAgroPlus', () => {
  it('ativa uma vez e preserva a data original nas chamadas seguintes', async () => {
    const { service, userModel } = makeService();
    const agroPlus = { active: true, activatedAt: new Date('2026-12-10') };
    userModel.findOneAndUpdate
      .mockReturnValueOnce(query({ agroPlus }))
      .mockReturnValueOnce(query(null));
    userModel.findById.mockReturnValue(query({ agroPlus }));
    await expect(service.activateAgroPlus(userId)).resolves.toEqual(agroPlus);
    expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userId, 'agroPlus.active': { $ne: true } },
      {
        $set: {
          'agroPlus.active': true,
          'agroPlus.activatedAt': expect.any(Date),
        },
      },
      { returnDocument: 'after' },
    );
    expect(userModel.findById).not.toHaveBeenCalled();
    await expect(service.activateAgroPlus(userId)).resolves.toEqual(agroPlus);
    expect(userModel.findById).toHaveBeenCalledWith(userId);
  });

  it('recusa usuário inexistente', async () => {
    const { service, userModel } = makeService();
    userModel.findOneAndUpdate.mockReturnValue(query(null));
    userModel.findById.mockReturnValue(query(null));
    await expect(service.activateAgroPlus(userId)).rejects.toThrow(
      NotFoundException,
    );
  });
});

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

  it('returns 404 when an address is not owned by the authenticated user', async () => {
    const { service, userModel } = makeService();
    userModel.findOneAndUpdate.mockReturnValue(query(null));

    await expect(
      service.updateAddress(userId, addressId, { city: 'Campinas' }),
    ).rejects.toThrow(NotFoundException);
    expect(userModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userId, 'addresses._id': addressId },
      { $set: { 'addresses.$.city': 'Campinas' } },
      { returnDocument: 'after', runValidators: true },
    );
  });
});
