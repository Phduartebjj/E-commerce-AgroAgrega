import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, UpdateQuery } from 'mongoose';
import type { UpdateMyProfileDto } from './dto/update-my-profile.dto.js';
import { User } from './schemas/user.schema.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async updateMyProfile(userId: string, dto: UpdateMyProfileDto) {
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
      .findByIdAndUpdate(userId, update, { new: true, runValidators: true })
      .select('+avatarPhoto')
      .lean()
      .exec();

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    return user;
  }
}
