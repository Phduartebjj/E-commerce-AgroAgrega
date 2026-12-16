import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Auth } from '../services/auth/auth.service';
import { TokenAuth } from '../services/auth/token.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  const apiUrl = environment.apiUrl.replace(/\/+$/, '');
  const authMock = {
    refreshSession: vi.fn(),
  };
  const tokenMock = {
    getAccessToken: vi.fn(),
    hasApiSession: vi.fn(),
  };

  beforeEach(() => {
    authMock.refreshSession.mockReturnValue(of(true));
    tokenMock.getAccessToken.mockReset();
    tokenMock.hasApiSession.mockReset();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Auth, useValue: authMock },
        { provide: TokenAuth, useValue: tokenMock },
      ],
    });

    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    vi.clearAllMocks();
  });

  it('renova a sessão e repete a requisição após receber 401', () => {
    tokenMock.getAccessToken.mockReturnValue('expired-access-token');
    tokenMock.hasApiSession.mockReturnValue(true);

    authMock.refreshSession.mockImplementation(() => {
      tokenMock.getAccessToken.mockReturnValue('renewed-access-token');
      return of(true);
    });

    let response: unknown;

    http
      .get(`${apiUrl}/products`)
      .subscribe((result) => {
        response = result;
      });

    const originalRequest = controller.expectOne(`${apiUrl}/products`);

    expect(originalRequest.request.headers.get('Authorization')).toBe(
      'Bearer expired-access-token',
    );

    originalRequest.flush(
      { message: 'Token expirado' },
      { status: 401, statusText: 'Unauthorized' },
    );

    const retryRequest = controller.expectOne(`${apiUrl}/products`);

    expect(retryRequest.request.headers.get('Authorization')).toBe(
      'Bearer renewed-access-token',
    );
    expect(authMock.refreshSession).toHaveBeenCalledTimes(1);

    retryRequest.flush({ success: true });

    expect(response).toEqual({ success: true });
  });

  it('não tenta renovar a própria rota de refresh', () => {
    tokenMock.getAccessToken.mockReturnValue('expired-access-token');

    http
      .post(`${apiUrl}/auth/refresh`, {})
      .subscribe();

    const request = controller.expectOne(`${apiUrl}/auth/refresh`);

    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(authMock.refreshSession).not.toHaveBeenCalled();

    request.flush({ success: true });
  });

  it('reutiliza o token mais recente quando outra requisição já renovou a sessão', () => {
    tokenMock.getAccessToken
      .mockReturnValueOnce('old-access-token')
      .mockReturnValueOnce('latest-access-token');
    tokenMock.hasApiSession.mockReturnValue(true);

    let response: unknown;

    http.get(`${apiUrl}/products`).subscribe((result) => {
      response = result;
    });

    const originalRequest = controller.expectOne(`${apiUrl}/products`);
    expect(originalRequest.request.headers.get('Authorization')).toBe(
      'Bearer old-access-token',
    );

    originalRequest.flush(
      { message: 'Token expirado' },
      { status: 401, statusText: 'Unauthorized' },
    );

    const retryRequest = controller.expectOne(`${apiUrl}/products`);
    expect(retryRequest.request.headers.get('Authorization')).toBe(
      'Bearer latest-access-token',
    );
    expect(authMock.refreshSession).not.toHaveBeenCalled();

    retryRequest.flush({ success: true });
    expect(response).toEqual({ success: true });
  });

  it('não tenta renovar quando não existe sessão API armazenada', () => {
    tokenMock.getAccessToken.mockReturnValue('expired-access-token');
    tokenMock.hasApiSession.mockReturnValue(false);

    let receivedError: unknown;

    http
      .get(`${apiUrl}/products`)
      .subscribe({
        error: (error: unknown) => {
          receivedError = error;
        },
      });

    const request = controller.expectOne(`${apiUrl}/products`);
    request.flush(
      { message: 'Não autorizado' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(authMock.refreshSession).not.toHaveBeenCalled();
    expect(receivedError).toBeDefined();
  });
});
