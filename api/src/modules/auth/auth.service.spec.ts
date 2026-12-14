import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { Model } from 'mongoose';
import bcrypt from 'bcryptjs';
import type { User } from '../users/schemas/user.schema.js';
import { AuthService } from './auth.service.js';

const fakeUser = {
  id: 'user-id-1',
  name: 'Teste',
  email: 'teste@agro.com',
  role: 'USER',
  avatarPreset: 'farmer',
};

const makeService = () => {
  const userModel = {
    findOne: vi.fn(),
    create: vi.fn(),
    findById: vi.fn(),
  };
  const jwtService = { signAsync: vi.fn().mockResolvedValue('fake-token') };

  const service = new AuthService(
    userModel as unknown as Model<User>,
    jwtService as unknown as JwtService,
  );
  return { service, userModel, jwtService };
};

const mockFindOneWithPassword = (
  userModel: ReturnType<typeof makeService>['userModel'],
  result: unknown,
) => {
  userModel.findOne.mockReturnValue({
    select: () => ({ exec: () => Promise.resolve(result) }),
  });
};

describe('AuthService', () => {
  describe('me', () => {
    it('returns the saved avatar photo and preferences without the password hash', async () => {
      const { service, userModel } = makeService();
      const query = {
        select: vi.fn().mockReturnThis(),
        lean: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue({
          ...fakeUser,
          avatarPhoto: 'data:image/jpeg;base64,/9j/',
          notificationPreferences: {
            ordersNotification: false,
            promotionsNotification: true,
          },
        }),
      };
      userModel.findById.mockReturnValue(query);

      const result = await service.me('user-id-1');

      expect(userModel.findById).toHaveBeenCalledWith('user-id-1');
      expect(query.select).toHaveBeenCalledWith('-passwordHash +avatarPhoto');
      expect(result).toHaveProperty('avatarPhoto');
      expect(result).toHaveProperty('notificationPreferences.ordersNotification', false);
    });
  });

  describe('register', () => {
    it('cria o usuário com a senha em hash e devolve token', async () => {
      const { service, userModel, jwtService } = makeService();
      userModel.findOne.mockResolvedValue(null);
      userModel.create.mockResolvedValue(fakeUser);

      const result = await service.register({
        name: 'Teste',
        email: 'teste@agro.com',
        password: 'senha1234',
      });

      const saved = userModel.create.mock.calls[0][0];
      expect(saved.passwordHash).not.toBe('senha1234');
      expect(await bcrypt.compare('senha1234', saved.passwordHash)).toBe(true);
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'user-id-1',
        email: 'teste@agro.com',
        role: 'USER',
      });
      expect(result.accessToken).toBe('fake-token');
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('recusa e-mail já cadastrado com 409', async () => {
      const { service, userModel } = makeService();
      userModel.findOne.mockResolvedValue({ _id: 'outro' });

      await expect(
        service.register({
          name: 'Teste',
          email: 'teste@agro.com',
          password: 'senha1234',
        }),
      ).rejects.toThrow(ConflictException);
      expect(userModel.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('devolve token com a senha certa', async () => {
      const { service, userModel } = makeService();
      const passwordHash = await bcrypt.hash('senha1234', 4);
      mockFindOneWithPassword(userModel, { ...fakeUser, passwordHash });

      const result = await service.login({
        email: 'teste@agro.com',
        password: 'senha1234',
      });

      expect(result.accessToken).toBe('fake-token');
    });

    it('recusa senha errada com 401', async () => {
      const { service, userModel } = makeService();
      const passwordHash = await bcrypt.hash('senha1234', 4);
      mockFindOneWithPassword(userModel, { ...fakeUser, passwordHash });

      await expect(
        service.login({ email: 'teste@agro.com', password: 'errada123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('recusa e-mail inexistente com 401', async () => {
      const { service, userModel } = makeService();
      mockFindOneWithPassword(userModel, null);

      await expect(
        service.login({ email: 'nao@existe.com', password: 'senha1234' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
