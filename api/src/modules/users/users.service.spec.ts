import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { createAddressSchema } from './dto/address.dto.js';
import { User } from './schemas/user.schema.js';
import { UsersService } from './users.service.js';

const userId = '665f12345678901234567890';
const addressId = '665f12345678901234567891';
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
  const service = new UsersService(userModel as unknown as Model<User>);
  return { service, userModel };
};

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
