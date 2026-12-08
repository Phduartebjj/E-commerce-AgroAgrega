import { InternalServerErrorException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { User } from './schemas/user.schema.js';

const STORE_SELLER_EMAIL = 'loja@agroagrega.com';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async findStoreSellerId(): Promise<Types.ObjectId> {
    const seller = await this.userModel
      .findOne({ email: STORE_SELLER_EMAIL, role: 'SELLER' })
      .select('_id')
      .exec();

    if (!seller) {
      throw new InternalServerErrorException(
        'Vendedor padrão não encontrado. Verifique a configuração da loja.',
      );
    }

    return seller._id;
  }

  async removeProductFromFavorites(
    productId: Types.ObjectId,
    session: ClientSession,
  ): Promise<void> {
    await this.userModel
      .updateMany(
        { favorites: productId },
        { $pull: { favorites: productId } },
        { session },
      )
      .exec();
  }
}
