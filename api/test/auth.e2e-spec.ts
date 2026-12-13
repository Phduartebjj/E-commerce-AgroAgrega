import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor.js';

import { AuthController } from '../src/modules/auth/auth.controller.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { JwtModule } from '@nestjs/jwt';

describe('AuthController (e2e)', () => {
  let app: INestApplication<App>;

  const googleResult = {
    accessToken: 'backend-jwt-example',
    user: {
      id: 'user-123',
      name: 'Ana Silva',
      email: 'ana@example.com',
      role: 'CUSTOMER',
    },
  };

  const forgotPasswordResult = {
    message: 'Se o e-mail estiver cadastrado, você receberá instruções.',
  };

  const resetPasswordResult = {
    message: 'Senha redefinida com sucesso.',
  };

  const authServiceMock = {
    loginWithGoogle: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    me: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    authServiceMock.loginWithGoogle.mockResolvedValue(googleResult);
    authServiceMock.forgotPassword.mockResolvedValue(forgotPasswordResult);
    authServiceMock.resetPassword.mockResolvedValue(resetPasswordResult);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'e2e-only-secret-do-not-use-in-production-123456',
        }),
      ],
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());

    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('POST /api/v1/auth/google', () => {
    it('deve autenticar com uma credencial Google válida', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/google')
        .send({ idToken: 'google-id-token-example' })
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: googleResult,
      });

      expect(authServiceMock.loginWithGoogle).toHaveBeenCalledWith(
        'google-id-token-example',
      );
    });

    it('deve rejeitar uma credencial Google vazia', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/google')
        .send({ idToken: '' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(authServiceMock.loginWithGoogle).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/auth/forgot-password', () => {
    it('deve solicitar recuperação com e-mail válido', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'ANA@EXAMPLE.COM' })
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: forgotPasswordResult,
      });

      expect(authServiceMock.forgotPassword).toHaveBeenCalledWith(
        'ana@example.com',
      );
    });

    it('deve rejeitar um e-mail inválido', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'email-invalido' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(authServiceMock.forgotPassword).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/auth/reset-password', () => {
    it('deve redefinir a senha com dados válidos', async () => {
      const token = 'a'.repeat(64);
      const password = 'NovaSenha123';

      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/reset-password')
        .send({ token, password })
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: resetPasswordResult,
      });

      expect(authServiceMock.resetPassword).toHaveBeenCalledWith(
        token,
        password,
      );
    });

    it('deve rejeitar um token com formato inválido', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/reset-password')
        .send({
          token: 'token-invalido',
          password: 'NovaSenha123',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(authServiceMock.resetPassword).not.toHaveBeenCalled();
    });
  });
});
