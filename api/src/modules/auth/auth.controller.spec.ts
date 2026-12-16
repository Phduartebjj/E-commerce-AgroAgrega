import { Test } from '@nestjs/testing';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { UnauthorizedException, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';

describe('AuthController (http)', () => {
  let app: INestApplication<App>;

  const authService = {
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    authService.login.mockResolvedValue({
      accessToken: 'jwt-token',
      refreshToken: 'a'.repeat(64),
      user: {
        id: 'user-1',
        name: 'Teste',
        email: 'teste@agro.com',
        role: 'USER',
        avatarPreset: 'farmer',
      },
    });

    authService.loginWithGoogle.mockResolvedValue({
      accessToken: 'jwt-token',
      refreshToken: 'a'.repeat(64),
    });

    authService.refresh.mockResolvedValue({
      accessToken: 'new-jwt-token',
      refreshToken: 'b'.repeat(64),
      user: {
        id: 'user-1',
        name: 'Teste',
        email: 'teste@agro.com',
        role: 'USER',
        avatarPreset: 'farmer',
      },
    });

    authService.logout.mockResolvedValue({
      message: 'Logout realizado com sucesso.',
    });

    authService.forgotPassword.mockResolvedValue({
      message:
        'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
    });

    authService.resetPassword.mockResolvedValue({
      message: 'Senha redefinida com sucesso.',
    });

    const moduleFixture = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])],
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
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

  describe('POST /auth/login', () => {
    it('não expõe o refresh token no JSON e o envia em cookie HttpOnly', async () => {
      const refreshToken = 'a'.repeat(64);
      const user = {
        id: 'user-1',
        name: 'Teste',
        email: 'teste@agro.com',
        role: 'USER',
        avatarPreset: 'farmer',
      };

      authService.login.mockResolvedValue({
        accessToken: 'jwt-token',
        refreshToken,
        user,
      });

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'teste@agro.com', password: 'senha-incorreta' })
        .expect(200);

      expect(response.body).toEqual({ accessToken: 'jwt-token', user });
      expect(response.body).not.toHaveProperty('refreshToken');

      const cookies = response.headers['set-cookie'] as string[];
      expect(cookies.join(';')).toContain(`agro_refresh=${refreshToken}`);
      expect(cookies.join(';')).toContain('HttpOnly');
      expect(cookies.join(';')).toContain('Path=/api/v1/auth');
      expect(cookies.join(';')).toContain('SameSite=Lax');
    });

    it('should block the sixth login request within one minute', async () => {
      authService.login.mockRejectedValue(
        new UnauthorizedException('Credenciais inválidas.'),
      );

      const credentials = {
        email: 'teste@agro.com',
        password: 'senha-incorreta',
      };

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send(credentials)
          .expect(401);
      }

      await request(app.getHttpServer())
        .post('/auth/login')
        .send(credentials)
        .expect(429);

      expect(authService.login).toHaveBeenCalledTimes(5);
    });
  });

  describe('POST /auth/refresh', () => {
    it('renova o cookie sem expor o refresh token no JSON', async () => {
      const previousToken = 'a'.repeat(64);
      const nextToken = 'b'.repeat(64);

      const response = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', `agro_refresh=${previousToken}`)
        .expect(200);

      expect(authService.refresh).toHaveBeenCalledWith(previousToken);
      expect(response.body).toMatchObject({
        accessToken: 'new-jwt-token',
        user: { id: 'user-1', email: 'teste@agro.com' },
      });
      expect(response.body).not.toHaveProperty('refreshToken');

      const cookies = response.headers['set-cookie'] as string[];
      expect(cookies.join(';')).toContain(`agro_refresh=${nextToken}`);
      expect(cookies.join(';')).toContain('HttpOnly');
    });
  });

  describe('POST /auth/logout', () => {
    it('revoga o refresh token e limpa o cookie', async () => {
      const refreshToken = 'c'.repeat(64);

      const response = await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Cookie', `agro_refresh=${refreshToken}`)
        .expect(200)
        .expect({ message: 'Logout realizado com sucesso.' });

      expect(authService.logout).toHaveBeenCalledWith(refreshToken);

      const cookies = response.headers['set-cookie'] as string[];
      expect(cookies.join(';')).toContain('Max-Age=0');
      expect(cookies.join(';')).toContain('HttpOnly');
      expect(cookies.join(';')).toContain('Path=/api/v1/auth');
    });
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
      const password = 'NovaSenha123!';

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
