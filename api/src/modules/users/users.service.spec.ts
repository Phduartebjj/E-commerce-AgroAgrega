import { NotFoundException } from '@nestjs/common';
import type { Model } from 'mongoose';
import type { User } from './schemas/user.schema.js';
import { UsersService } from './users.service.js';

const makeService = () => {
  const query = {
    select: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnThis(),
    exec: vi.fn(),
  };
  const userModel = {
    findByIdAndUpdate: vi.fn().mockReturnValue(query),
  };
  return {
    service: new UsersService(userModel as unknown as Model<User>),
    userModel,
    query,
  };
};

describe('UsersService', () => {
  it('persists avatar photo and preferences and returns the photo', async () => {
    const { service, userModel, query } = makeService();
    const updatedUser = {
      id: 'user-id',
      avatarPhoto: 'data:image/jpeg;base64,/9j/',
      notificationPreferences: { ordersNotification: false },
    };
    query.exec.mockResolvedValue(updatedUser);

    const result = await service.updateMyProfile('user-id', {
      avatarPhoto: updatedUser.avatarPhoto,
      notificationPreferences: { ordersNotification: false },
    });

    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'user-id',
      {
        $set: {
          avatarPhoto: updatedUser.avatarPhoto,
          'notificationPreferences.ordersNotification': false,
        },
      },
      { new: true, runValidators: true },
    );
    expect(query.select).toHaveBeenCalledWith('+avatarPhoto');
    expect(result).toEqual(updatedUser);
  });

  it('clears a custom photo when a preset avatar is selected', async () => {
    const { service, userModel, query } = makeService();
    query.exec.mockResolvedValue({ id: 'user-id', avatarPreset: 'waving' });

    await service.updateMyProfile('user-id', { avatarPreset: 'waving' });

    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'user-id',
      { $set: { avatarPreset: 'waving' }, $unset: { avatarPhoto: 1 } },
      { new: true, runValidators: true },
    );
  });

  it('reports a missing user', async () => {
    const { service, query } = makeService();
    query.exec.mockResolvedValue(null);

    await expect(
      service.updateMyProfile('missing-user', { avatarPreset: 'farmer' }),
    ).rejects.toThrow(NotFoundException);
  });
});
