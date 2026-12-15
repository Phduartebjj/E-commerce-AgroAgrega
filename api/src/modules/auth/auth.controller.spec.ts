import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';

describe('AuthController (http)', () => {
  let app: INestApplication<App>;

  const authService = {
    loginWithGoogle: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    authService.loginWithGoogle.mockResolvedValue({
      accessToken: 'jwt-token',
    });

    authService.forgotPassword.mockResolvedValue({
      message:
        'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
    });

    authService.resetPassword.mockResolvedValue({
      message: 'Senha redefinida com sucesso.',
    });

    const moduleFixture = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: vi.fn().mockReturnValue(true),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('POST /auth/google', () => {
    it('should authenticate using a Google ID token', async () => {
      await request(app.getHttpServer())
        .post('/auth/google')
        .send({ idToken: 'google-id-token' })
        .expect(200)
        .expect({ accessToken: 'jwt-token' });

      expect(authService.loginWithGoogle).toHaveBeenCalledWith(
        'google-id-token',
      );
    });

    it('should reject an invalid Google ID token payload', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/google')
        .send({ idToken: '' })
        .expect(400);

      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'idToken' })]),
      );

      expect(authService.loginWithGoogle).not.toHaveBeenCalled();
    });
  });

  describe('POST /auth/forgot-password', () => {
    it('should request password recovery', async () => {
      await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: '  TESTE@AGRO.COM  ' })
        .expect(200)
        .expect({
          message:
            'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
        });

      expect(authService.forgotPassword).toHaveBeenCalledWith('teste@agro.com');
    });

    it('should reject an invalid email', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: 'email-invalido' })
        .expect(400);

      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'email' })]),
      );

      expect(authService.forgotPassword).not.toHaveBeenCalled();
    });
  });

  describe('POST /auth/reset-password', () => {
    it('should reset the password using a valid token', async () => {
      const token = 'a'.repeat(64);
      const password = 'NovaSenha123';

      await request(app.getHttpServer())
        .post('/auth/reset-password')
        .send({ token, password })
        .expect(200)
        .expect({ message: 'Senha redefinida com sucesso.' });

      expect(authService.resetPassword).toHaveBeenCalledWith(token, password);
    });

    it('should reject an invalid token and password', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/reset-password')
        .send({
          token: 'token-invalido',
          password: '123',
        })
        .expect(400);

      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'token' }),
          expect.objectContaining({ field: 'password' }),
        ]),
      );

      expect(authService.resetPassword).not.toHaveBeenCalled();
    });
  });
});
