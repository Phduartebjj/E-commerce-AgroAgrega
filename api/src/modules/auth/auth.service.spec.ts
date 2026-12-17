import { createHash } from 'node:crypto';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { OAuth2Client } from 'google-auth-library';
import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { Model } from 'mongoose';
import bcrypt from 'bcryptjs';
import type { User } from '../users/schemas/user.schema.js';
import type { EmailService } from '../email/email.service.js';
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
    updateOne: vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue({ matchedCount: 1 }),
    }),
  };

  const jwtService = {
    signAsync: vi.fn().mockResolvedValue('fake-token'),
  };

  const emailService = {
    sendPasswordReset: vi.fn().mockResolvedValue(undefined),
  };

  const configService = {
    getOrThrow: vi.fn((key: string) => {
      if (key === 'GOOGLE_CLIENT_ID') {
        return 'test-google-client-id';
      }

      if (key === 'FRONTEND_URL') {
        return ['http://localhost:4200'];
      }

      throw new Error(`Configuração não encontrada: ${key}`);
    }),
    get: vi.fn((key: string) => {
      if (key === 'GOOGLE_CLIENT_ID') {
        return 'test-google-client-id';
      }

      if (key === 'NODE_ENV') {
        return 'development';
      }

      if (key === 'FRONTEND_PUBLIC_URL') {
        return 'https://phduartebjj.github.io/E-commerce-AgroAgrega/';
      }

      return undefined;
    }),
  };

  const service = new AuthService(
    userModel as unknown as Model<User>,
    jwtService as unknown as JwtService,
    configService as unknown as ConfigService,
    emailService as unknown as EmailService,
  );

  return { service, userModel, jwtService, configService, emailService };
};

const mockFindOneWithPassword = (
  userModel: ReturnType<typeof makeService>['userModel'],
  result: unknown,
) => {
  userModel.findOne.mockReturnValue({
    select: () => ({
      exec: () => Promise.resolve(result),
    }),
  });
};

const mockFindOneResults = (
  userModel: ReturnType<typeof makeService>['userModel'],
  results: unknown[],
) => {
  userModel.findOne.mockImplementation(() => ({
    exec: vi.fn().mockResolvedValue(results.shift() ?? null),
  }));
};

const mockGoogleToken = (payload: Record<string, unknown> | undefined) => {
  const ticket = {
    getPayload: vi.fn().mockReturnValue(payload),
  };

  vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue(
    ticket as never,
  );

  return ticket;
};

describe('AuthService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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

      mockFindOneWithPassword(userModel, {
        ...fakeUser,
        passwordHash,
      });

      const result = await service.login({
        email: 'teste@agro.com',
        password: 'senha1234',
      });

      expect(result.accessToken).toBe('fake-token');
      expect(result.refreshToken).toEqual(expect.any(String));

      const [filter, update] = userModel.updateOne.mock.calls[0];

      expect(filter).toEqual({ _id: fakeUser.id });
      expect(update.$set.refreshTokenHash).toBe(
        createHash('sha256').update(result.refreshToken).digest('hex'),
      );
      expect(update.$set.refreshTokenExpiresAt).toBeInstanceOf(Date);
      expect(update.$set).not.toHaveProperty('refreshToken');
    });

    it('recusa senha errada com 401', async () => {
      const { service, userModel } = makeService();
      const passwordHash = await bcrypt.hash('senha1234', 4);

      mockFindOneWithPassword(userModel, {
        ...fakeUser,
        passwordHash,
      });

      await expect(
        service.login({
          email: 'teste@agro.com',
          password: 'errada123',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('recusa e-mail inexistente com 401', async () => {
      const { service, userModel } = makeService();

      mockFindOneWithPassword(userModel, null);

      await expect(
        service.login({
          email: 'nao@existe.com',
          password: 'senha1234',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('renova a sessão e invalida o hash anterior por rotação', async () => {
      const { service, userModel, jwtService } = makeService();
      const oldToken = 'a'.repeat(64);
      const oldHash = createHash('sha256').update(oldToken).digest('hex');
      const user = { _id: 'user-id-1', ...fakeUser };

      const query = {
        select: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(user),
      };
      userModel.findOne.mockReturnValue(query);

      const result = await service.refresh(oldToken);

      expect(userModel.findOne).toHaveBeenCalledWith({
        refreshTokenHash: oldHash,
        refreshTokenExpiresAt: { $gt: expect.any(Date) },
      });
      expect(query.select).toHaveBeenCalledWith(
        '+refreshTokenHash +refreshTokenExpiresAt',
      );
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: fakeUser.id,
        email: fakeUser.email,
        role: fakeUser.role,
      });

      expect(result.accessToken).toBe('fake-token');
      expect(result.refreshToken).toMatch(/^[a-f0-9]{64}$/);
      expect(result.refreshToken).not.toBe(oldToken);

      const [filter, update] = userModel.updateOne.mock.calls[0];

      expect(filter).toEqual({
        _id: user._id,
        refreshTokenHash: oldHash,
        refreshTokenExpiresAt: { $gt: expect.any(Date) },
      });
      expect(update.$set.refreshTokenHash).toBe(
        createHash('sha256').update(result.refreshToken).digest('hex'),
      );
      expect(update.$set.refreshTokenHash).not.toBe(oldHash);
      expect(update.$set.refreshTokenExpiresAt).toBeInstanceOf(Date);
    });

    it('rejeita refresh token inexistente ou expirado', async () => {
      const { service, userModel } = makeService();
      const query = {
        select: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(null),
      };
      userModel.findOne.mockReturnValue(query);

      await expect(service.refresh('a'.repeat(64))).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userModel.updateOne).not.toHaveBeenCalled();
    });

    it('rejeita a segunda renovação concorrente do mesmo token', async () => {
      const { service, userModel } = makeService();
      const oldToken = 'b'.repeat(64);
      const oldHash = createHash('sha256').update(oldToken).digest('hex');
      const user = { _id: 'user-id-1', ...fakeUser };

      userModel.findOne.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(user),
      });
      userModel.updateOne.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ matchedCount: 0 }),
      });

      await expect(service.refresh(oldToken)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userModel.updateOne).toHaveBeenCalledWith(
        expect.objectContaining({ refreshTokenHash: oldHash }),
        expect.objectContaining({
          $set: expect.objectContaining({
            refreshTokenHash: expect.any(String),
          }),
        }),
      );
    });

    it('rejeita token malformado antes de consultar o banco', async () => {
      const { service, userModel } = makeService();

      await expect(service.refresh('token-invalido')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userModel.findOne).not.toHaveBeenCalled();
      expect(userModel.updateOne).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('remove o hash e a expiração do refresh token', async () => {
      const { service, userModel } = makeService();
      const token = 'c'.repeat(64);
      const tokenHash = createHash('sha256').update(token).digest('hex');

      const result = await service.logout(token);

      expect(userModel.updateOne).toHaveBeenCalledWith(
        { refreshTokenHash: tokenHash },
        {
          $unset: {
            refreshTokenHash: 1,
            refreshTokenExpiresAt: 1,
          },
        },
      );
      expect(result.message).toBe('Logout realizado com sucesso.');
    });

    it('não consulta o banco quando o refresh token não é válido', async () => {
      const { service, userModel } = makeService();

      await service.logout(undefined);

      expect(userModel.updateOne).not.toHaveBeenCalled();
    });
  });

  describe('loginWithGoogle', () => {
    it('normaliza o e-mail Google antes de consultar e criar a conta', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        sub: 'google-sub-1',
        email: ' TESTE@AGRO.COM ',
        email_verified: true,
        name: 'Teste Google',
      });

      mockFindOneResults(userModel, [null, null]);
      userModel.create.mockResolvedValue(fakeUser);

      await service.loginWithGoogle('valid-id-token');

      expect(userModel.findOne).toHaveBeenNthCalledWith(1, {
        googleId: 'google-sub-1',
      });

      expect(userModel.findOne).toHaveBeenNthCalledWith(2, {
        email: 'teste@agro.com',
      });

      expect(userModel.create).toHaveBeenCalledWith({
        name: 'Teste Google',
        email: 'teste@agro.com',
        googleId: 'google-sub-1',
      });
    });

    it('reutiliza a conta quando outra requisição cria o mesmo Google ID simultaneamente', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        sub: 'google-sub-1',
        email: 'teste@agro.com',
        email_verified: true,
        name: 'Teste Google',
      });

      mockFindOneResults(userModel, [null, null, fakeUser]);

      userModel.create.mockRejectedValue({ code: 11000 });

      const result = await service.loginWithGoogle('valid-id-token');

      expect(result.accessToken).toBe('fake-token');
      expect(userModel.create).toHaveBeenCalledTimes(1);
      expect(userModel.findOne).toHaveBeenCalledTimes(3);
    });

    it('rejeita conflito de e-mail quando não encontra a conta Google concorrente', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        sub: 'google-sub-1',
        email: 'teste@agro.com',
        email_verified: true,
        name: 'Teste Google',
      });

      mockFindOneResults(userModel, [null, null, null]);

      userModel.create.mockRejectedValue({ code: 11000 });

      await expect(service.loginWithGoogle('valid-id-token')).rejects.toThrow(
        ConflictException,
      );

      expect(userModel.create).toHaveBeenCalledTimes(1);
      expect(userModel.findOne).toHaveBeenCalledTimes(3);
    });
    it('autentica um usuário Google já existente', async () => {
      const { service, userModel, configService } = makeService();

      const verifySpy = vi
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockResolvedValue({
          getPayload: () => ({
            sub: 'google-sub-1',
            email: 'teste@agro.com',
            email_verified: true,
            name: 'Teste Google',
          }),
        } as never);

      userModel.findOne.mockReturnValue({
        exec: vi.fn().mockResolvedValue(fakeUser),
      });

      const result = await service.loginWithGoogle('valid-id-token');

      expect(result.accessToken).toBe('fake-token');

      expect(verifySpy).toHaveBeenCalledWith({
        idToken: 'valid-id-token',
        audience: 'test-google-client-id',
      });

      expect(configService.get).toHaveBeenCalledWith('GOOGLE_CLIENT_ID');

      expect(userModel.create).not.toHaveBeenCalled();
    });

    it('recusa login Google quando não existe cliente configurado', async () => {
      const { service, userModel, configService } = makeService();

      configService.get.mockReturnValue(undefined);

      const verifySpy = vi
        .spyOn(OAuth2Client.prototype, 'verifyIdToken')
        .mockRejectedValue(new Error('Unexpected Google verification'));

      await expect(service.loginWithGoogle('valid-id-token')).rejects.toThrow(
        ServiceUnavailableException,
      );

      expect(verifySpy).not.toHaveBeenCalled();
      expect(userModel.findOne).not.toHaveBeenCalled();
      expect(userModel.create).not.toHaveBeenCalled();
    });

    it('rejeita um token Google inválido', async () => {
      const { service, userModel } = makeService();

      vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValue(
        new Error('Invalid token'),
      );

      await expect(service.loginWithGoogle('invalid-id-token')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userModel.findOne).not.toHaveBeenCalled();
      expect(userModel.create).not.toHaveBeenCalled();
    });

    it('rejeita um token com e-mail não verificado', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        sub: 'google-sub-1',
        email: 'teste@agro.com',
        email_verified: false,
        name: 'Teste Google',
      });

      await expect(service.loginWithGoogle('valid-id-token')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userModel.findOne).not.toHaveBeenCalled();
      expect(userModel.create).not.toHaveBeenCalled();
    });

    it('rejeita um payload sem identificador Google (sub)', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        email: 'teste@agro.com',
        email_verified: true,
        name: 'Teste Google',
      });

      await expect(service.loginWithGoogle('valid-id-token')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userModel.findOne).not.toHaveBeenCalled();
      expect(userModel.create).not.toHaveBeenCalled();
    });

    it('rejeita um payload sem e-mail', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        sub: 'google-sub-1',
        email_verified: true,
        name: 'Teste Google',
      });

      await expect(service.loginWithGoogle('valid-id-token')).rejects.toThrow(
        UnauthorizedException,
      );

      expect(userModel.findOne).not.toHaveBeenCalled();
      expect(userModel.create).not.toHaveBeenCalled();
    });

    it('cria uma conta quando o usuário Google ainda não existe', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        sub: 'google-sub-1',
        email: 'teste@agro.com',
        email_verified: true,
        name: 'Teste Google',
      });

      mockFindOneResults(userModel, [null, null]);
      userModel.create.mockResolvedValue(fakeUser);

      const result = await service.loginWithGoogle('valid-id-token');

      expect(userModel.create).toHaveBeenCalledWith({
        name: 'Teste Google',
        email: 'teste@agro.com',
        googleId: 'google-sub-1',
      });

      expect(result.accessToken).toBe('fake-token');
    });

    it('não vincula automaticamente uma conta existente pelo e-mail', async () => {
      const { service, userModel } = makeService();

      mockGoogleToken({
        sub: 'google-sub-1',
        email: 'teste@agro.com',
        email_verified: true,
        name: 'Teste Google',
      });

      mockFindOneResults(userModel, [null, fakeUser]);

      await expect(service.loginWithGoogle('valid-id-token')).rejects.toThrow(
        ConflictException,
      );

      expect(userModel.create).not.toHaveBeenCalled();
    });
  });

  describe('forgotPassword', () => {
    it('retorna uma mensagem genérica quando o e-mail não está cadastrado', async () => {
      const { service, userModel, emailService } = makeService();

      userModel.findOne.mockReturnValue({
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(null),
        }),
      });
      const result = await service.forgotPassword('inexistente@agro.com');

      expect(result.message).toBe(
        'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
      );

      expect(userModel.findOne).toHaveBeenCalledWith({
        email: 'inexistente@agro.com',
      });

      expect(userModel.updateOne).not.toHaveBeenCalled();
      expect(emailService.sendPasswordReset).not.toHaveBeenCalled();
    });

    it('gera token seguro, armazena somente o hash e define expiração de 15 minutos', async () => {
      const { service, userModel, emailService } = makeService();

      const user = { _id: 'user-id-1' };
      const fixedNow = new Date('2026-12-12T18:00:00.000Z').getTime();

      vi.spyOn(Date, 'now').mockReturnValue(fixedNow);

      userModel.findOne.mockReturnValue({
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(user),
        }),
      });

      userModel.updateOne.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ matchedCount: 1 }),
      });

      await service.forgotPassword('teste@agro.com');

      expect(emailService.sendPasswordReset).toHaveBeenCalledTimes(1);
      const [sentEmail, link] = emailService.sendPasswordReset.mock.calls[0];

      expect(sentEmail).toBe('teste@agro.com');
      expect(new URL(link).pathname).toBe(
        '/E-commerce-AgroAgrega/reset-password',
      );

      expect(userModel.updateOne).toHaveBeenCalledTimes(1);

      const [filter, update] = userModel.updateOne.mock.calls[0];

      expect(filter).toEqual({ _id: 'user-id-1' });

      const storedReset = update.$set.passwordReset;

      expect(storedReset.tokenHash).toMatch(/^[a-f0-9]{64}$/);

      const parsedUrl = new URL(link);

      expect(parsedUrl.searchParams.has('token')).toBe(false);
      expect(parsedUrl.hash.startsWith('#token=')).toBe(true);

      const token = new URLSearchParams(parsedUrl.hash.slice(1)).get('token');

      expect(token).toMatch(/^[a-f0-9]{64}$/);

      const expectedHash = createHash('sha256').update(token!).digest('hex');

      expect(storedReset.tokenHash).toBe(expectedHash);

      expect(storedReset.tokenHash).not.toBe(token);

      expect(storedReset.expiresAt).toEqual(
        new Date(fixedNow + 15 * 60 * 1000),
      );
    });

    it('invalida o token quando o envio do e-mail falha', async () => {
      const { service, userModel, emailService } = makeService();

      userModel.findOne.mockReturnValue({
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue({ _id: 'user-id-1' }),
        }),
      });

      userModel.updateOne.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ matchedCount: 1 }),
      });

      emailService.sendPasswordReset.mockRejectedValue(
        new Error('Falha simulada no Resend'),
      );

      const result = await service.forgotPassword('teste@agro.com');

      expect(result.message).toBe(
        'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
      );
      expect(userModel.updateOne).toHaveBeenCalledTimes(2);

      const [cleanupFilter, cleanupUpdate] = userModel.updateOne.mock.calls[1];

      expect(cleanupFilter).toEqual({
        _id: 'user-id-1',
        'passwordReset.tokenHash': expect.any(String),
      });
      expect(cleanupUpdate.$unset).toEqual({ passwordReset: 1 });
    });
  });

  describe('resetPassword', () => {
    it('rejeita a redefinição quando o token deixa de ser válido antes da atualização', async () => {
      const { service, userModel } = makeService();

      const token = 'a'.repeat(64);

      userModel.findOne.mockReturnValue({
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue({ _id: 'user-id-1' }),
        }),
      });

      userModel.updateOne.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ matchedCount: 0 }),
      });

      await expect(
        service.resetPassword(token, 'NovaSenha123'),
      ).rejects.toThrow(BadRequestException);

      expect(userModel.updateOne).toHaveBeenCalledTimes(1);
    });

    it('rejeita token inválido ou expirado', async () => {
      const { service, userModel } = makeService();

      userModel.findOne.mockReturnValue({
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(null),
        }),
      });

      await expect(
        service.resetPassword('a'.repeat(64), 'NovaSenha123'),
      ).rejects.toThrow(BadRequestException);

      expect(userModel.updateOne).not.toHaveBeenCalled();

      expect(
        userModel.findOne.mock.calls[0][0]['passwordReset.expiresAt'].$gt,
      ).toBeInstanceOf(Date);
    });

    it('redefine a senha com token válido e invalida o token após o uso', async () => {
      const { service, userModel } = makeService();

      const token = 'a'.repeat(64);
      const tokenHash = createHash('sha256').update(token).digest('hex');

      const user = { _id: 'user-id-1' };

      userModel.findOne.mockReturnValue({
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(user),
        }),
      });

      userModel.updateOne.mockReturnValue({
        exec: vi.fn().mockResolvedValue({ matchedCount: 1 }),
      });

      const result = await service.resetPassword(token, 'NovaSenha123');

      expect(userModel.findOne).toHaveBeenCalledWith({
        'passwordReset.tokenHash': tokenHash,
        'passwordReset.expiresAt': {
          $gt: expect.any(Date),
        },
      });

      expect(userModel.updateOne).toHaveBeenCalledTimes(1);

      const [filter, update] = userModel.updateOne.mock.calls[0];

      expect(filter).toMatchObject({
        _id: user._id,
        'passwordReset.tokenHash': tokenHash,
      });

      expect(filter['passwordReset.expiresAt'].$gt).toBeInstanceOf(Date);

      expect(update.$set.passwordHash).not.toBe('NovaSenha123');

      expect(
        await bcrypt.compare('NovaSenha123', update.$set.passwordHash),
      ).toBe(true);

      expect(update.$unset).toEqual({
        passwordReset: 1,
        refreshTokenHash: 1,
        refreshTokenExpiresAt: 1,
      });

      expect(result.message).toBe('Senha redefinida com sucesso.');
    });
  });
});
