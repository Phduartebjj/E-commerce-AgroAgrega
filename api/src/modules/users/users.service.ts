import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type UpdateQuery } from 'mongoose';
import {
  ProductsService,
  toProductResponse,
  type LeanProduct,
} from '../products/products.service.js';
import type { CreateAddressDto, UpdateAddressDto } from './dto/address.dto.js';
import type { UpdateMyProfileDto } from './dto/update-my-profile.dto.js';
import { Address, User } from './schemas/user.schema.js';

const MAX_ADDRESSES = 5;
const activeFavorites = { path: 'favorites', match: { active: true } };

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
    private readonly productsService: ProductsService,
  ) {}

  async activateAgroPlus(userId: string) {
    this.validateId(userId);
    const updated = await this.userModel
      .findOneAndUpdate(
        { _id: userId, 'agroPlus.active': { $ne: true } },
        {
          $set: { 'agroPlus.active': true, 'agroPlus.activatedAt': new Date() },
        },
        { returnDocument: 'after' },
      )
      .select('agroPlus')
      .exec();
    const user =
      updated ??
      (await this.userModel.findById(userId).select('agroPlus').exec());
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    return user.agroPlus
  };
  async updateMyProfile(userId: string, dto: UpdateMyProfileDto) {
    this.validateId(userId);
    const set: Record<string, string | boolean> = {};
    const update: UpdateQuery<User> = {};

    if (dto.avatarPreset !== undefined) {
      set.avatarPreset = dto.avatarPreset;
    }

    if (dto.avatarPhoto !== undefined) {
      set.avatarPhoto = dto.avatarPhoto;
    }

    if (dto.notificationPreferences) {
      for (const [key, value] of Object.entries(dto.notificationPreferences)) {
        set[`notificationPreferences.${key}`] = value;
      }
    }

    if (Object.keys(set).length > 0) {
      update.$set = set;
    }

    if (dto.avatarPreset !== undefined && dto.avatarPhoto === undefined) {
      update.$unset = { avatarPhoto: 1 };
    }

    const user = await this.userModel
      .findByIdAndUpdate(userId, update, {
        returnDocument: 'after',
        runValidators: true,
      })
      .select('+avatarPhoto')
      .lean()
      .exec();

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    return {
      avatarPreset: user.avatarPreset,
      avatarPhoto: user.avatarPhoto,
      notificationPreferences: user.notificationPreferences,
    };
  }

  async listFavorites(userId: string) {
    this.validateId(userId);
    const user = await this.userModel
      .findById(userId)
      .select('favorites')
      .lean()
      .populate<{ favorites: LeanProduct[] }>(activeFavorites)
      .exec();
    return this.toFavoritesResponse(user);
  }

  async updateFavorite(userId: string, productId: string, add: boolean) {
    this.validateId(userId);
    if (add) await this.productsService.findById(productId);

    const user = await this.userModel
      .findOneAndUpdate(
        { _id: userId },
        { [add ? '$addToSet' : '$pull']: { favorites: productId } },
        { returnDocument: 'after' },
      )
      .select('favorites')
      .lean()
      .populate<{ favorites: LeanProduct[] }>(activeFavorites)
      .exec();
    return this.toFavoritesResponse(user);
  }

  private toFavoritesResponse(user: { favorites: LeanProduct[] } | null) {
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    return (user.favorites ?? []).map(toProductResponse);
  }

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
