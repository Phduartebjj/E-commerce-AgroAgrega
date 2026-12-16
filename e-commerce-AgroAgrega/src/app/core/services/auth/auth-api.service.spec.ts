import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AuthApiService, AuthSessionData } from './auth-api.service';

import type { ApiSuccessResponse } from '../../models/api-response.model';
import { environment } from '../../../../environments/environment';

describe('AuthApiService', () => {
  let service: AuthApiService;
  let http: HttpTestingController;

  const authUrl = `${environment.apiUrl.replace(/\/+$/, '')}/auth`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AuthApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('deve autenticar com Google e receber a sessão da API', () => {
    const user = {
      id: 'user-1',
      name: 'Cliente API',
      email: 'cliente@example.com',
      role: 'USER' as const,
      avatarPreset: 'farmer',
    };

    const expected: ApiSuccessResponse<AuthSessionData> = {
      success: true,
      data: {
        accessToken: 'api-access-token',
        user,
      },
    };

    let result: ApiSuccessResponse<AuthSessionData> | undefined;

    service.loginWithGoogle('google-id-token').subscribe((response) => {
      result = response;
    });

    const request = http.expectOne(`${authUrl}/google`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      idToken: 'google-id-token',
    });

    request.flush(expected);

    expect(result).toEqual(expected);
  });

  it('deve enviar credenciais no login', () => {
    let result: unknown;

    service.login('cliente@example.com', 'Senha123!').subscribe((response) => {
      result = response;
    });

    const request = http.expectOne(`${authUrl}/login`);

    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({
      email: 'cliente@example.com',
      password: 'Senha123!',
    });

    request.flush({
      success: true,
      data: {
        accessToken: 'api-access-token',
        user: {
          id: 'user-1',
          name: 'Cliente API',
          email: 'cliente@example.com',
          role: 'USER',
          avatarPreset: 'farmer',
        },
      },
    });

    expect(result).toBeDefined();
  });

  it('deve renovar a sessão enviando o cookie HttpOnly', () => {
    let result: unknown;

    service.refresh().subscribe((response) => {
      result = response;
    });

    const request = http.expectOne(`${authUrl}/refresh`);

    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({});

    request.flush({
      success: true,
      data: {
        accessToken: 'new-access-token',
        user: {
          id: 'user-1',
          name: 'Cliente API',
          email: 'cliente@example.com',
          role: 'USER',
          avatarPreset: 'farmer',
        },
      },
    });

    expect(result).toBeDefined();
  });

  it('deve realizar logout enviando o cookie HttpOnly', () => {
    let result: unknown;

    service.logout().subscribe((response) => {
      result = response;
    });

    const request = http.expectOne(`${authUrl}/logout`);

    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);

    request.flush({
      success: true,
      data: { message: 'Logout realizado com sucesso.' },
    });

    expect(result).toBeDefined();
  });

  it('deve solicitar recuperação de senha pelo e-mail', () => {
    const email = 'cliente@example.com';

    let result: unknown;

    service.requestPasswordRecovery(email).subscribe((response) => {
      result = response;
    });

    const request = http.expectOne(`${authUrl}/forgot-password`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email });

    request.flush({
      success: true,
      data: {
        message:
          'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
      },
    });

    expect(result).toEqual({
      success: true,
      data: {
        message:
          'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
      },
    });
  });

  it('deve redefinir a senha usando o token de recuperação', () => {
    const token = 'a'.repeat(64);
    const password = 'NovaSenha123';

    let result: unknown;

    service.resetPassword(token, password).subscribe((response) => {
      result = response;
    });

    const request = http.expectOne(`${authUrl}/reset-password`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      token,
      password,
    });

    request.flush({
      success: true,
      data: {
        message: 'Senha redefinida com sucesso.',
      },
    });

    expect(result).toEqual({
      success: true,
      data: {
        message: 'Senha redefinida com sucesso.',
      },
    });
  });
});
