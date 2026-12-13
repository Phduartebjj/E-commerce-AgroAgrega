import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type { CreateAddressDto, UpdateAddressDto } from './dto/address.dto.js';
import { Address, User } from './schemas/user.schema.js';

const MAX_ADDRESSES = 5;

export interface AddressResponse {
  id: string;
  fullName: string;
  cep: string;
  address: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  complement?: string;
  referencePoint?: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async listAddresses(userId: string): Promise<AddressResponse[]> {
    this.validateId(userId);
    const user = await this.userModel
      .findById(userId)
      .select('addresses')
      .exec();

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    return (user.addresses ?? []).map((address) =>
      this.toAddressResponse(address),
    );
  }

  async createAddress(
    userId: string,
    address: CreateAddressDto,
  ): Promise<AddressResponse> {
    this.validateId(userId);
    const user = await this.userModel
      .findOneAndUpdate(
        { _id: userId, 'addresses.4': { $exists: false } },
        { $push: { addresses: address } },
        { returnDocument: 'after', runValidators: true },
      )
      .select('addresses')
      .exec();

    if (!user) {
      const exists = await this.userModel.exists({ _id: userId });
      if (!exists) {
        throw new NotFoundException('Usuário não encontrado.');
      }

      throw new BadRequestException({
        code: 'ADDRESS_LIMIT_REACHED',
        message: `Máximo de ${MAX_ADDRESSES} endereços permitidos.`,
      });
    }

    const addedAddress = user.addresses?.[user.addresses.length - 1];
    if (!addedAddress) {
      throw new InternalServerErrorException(
        'Não foi possível confirmar o endereço salvo.',
      );
    }

    return this.toAddressResponse(addedAddress);
  }

  async updateAddress(
    userId: string,
    addressId: string,
    updates: UpdateAddressDto,
  ): Promise<AddressResponse> {
    this.validateId(userId);
    this.validateId(addressId, 'Endereço não encontrado.');

    const fields: Record<string, string> = {};
    for (const field of Object.keys(updates) as (keyof UpdateAddressDto)[]) {
      const value = updates[field];
      if (value !== undefined) {
        fields[`addresses.$.${field}`] = value;
      }
    }

    const user = await this.userModel
      .findOneAndUpdate(
        { _id: userId, 'addresses._id': addressId },
        { $set: fields },
        { returnDocument: 'after', runValidators: true },
      )
      .select('addresses')
      .exec();

    const updatedAddress = user?.addresses?.find(
      (address) => address._id.toString() === addressId,
    );
    if (!updatedAddress) {
      throw new NotFoundException('Endereço não encontrado.');
    }

    return this.toAddressResponse(updatedAddress);
  }

  async deleteAddress(
    userId: string,
    addressId: string,
  ): Promise<{ id: string }> {
    this.validateId(userId);
    this.validateId(addressId, 'Endereço não encontrado.');
    const user = await this.userModel
      .findOneAndUpdate(
        { _id: userId, 'addresses._id': addressId },
        { $pull: { addresses: { _id: addressId } } },
        { returnDocument: 'after' },
      )
      .select('_id')
      .exec();

    if (!user) {
      throw new NotFoundException('Endereço não encontrado.');
    }

    return { id: addressId };
  }

  private validateId(id: string, message = 'Usuário não encontrado.'): void {
    if (!/^[\da-f]{24}$/i.test(id) || !Types.ObjectId.isValid(id)) {
      throw new NotFoundException(message);
    }
  }

  private toAddressResponse(address: Address): AddressResponse {
    return {
      id: address._id.toString(),
      fullName: address.fullName,
      cep: address.cep,
      address: address.address,
      number: address.number,
      neighborhood: address.neighborhood,
      city: address.city,
      state: address.state,
      ...(address.complement === undefined
        ? {}
        : { complement: address.complement }),
      ...(address.referencePoint === undefined
        ? {}
        : { referencePoint: address.referencePoint }),
    };
  }
}
