import { HttpClient, HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';

import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authInterceptor } from './auth.interceptor';
import { TokenAuth } from '../services/auth/token.service';
import { environment } from '../../../environments/environment';

describe('AuthInterceptor', () => {
  let http: HttpTestingController;

  const tokenAuthMock = {
    getAccessToken: vi.fn(),
    checkToken: vi.fn(),
  };

  const apiUrl = `${environment.apiUrl.replace(/\/+$/, '')}/auth/me`;

  beforeEach(() => {
    vi.clearAllMocks();

    tokenAuthMock.getAccessToken.mockReturnValue('valid-api-token');
    tokenAuthMock.checkToken.mockReturnValue(true);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: TokenAuth,
          useValue: tokenAuthMock,
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('deve adicionar Bearer token nas requisições à API', () => {
    const httpClient = TestBed.inject(HttpClient);

    httpClient.get(apiUrl).subscribe();

    const request = http.expectOne(apiUrl);

    expect(request.request.headers.get('Authorization')).toBe('Bearer valid-api-token');

    request.flush({});
  });

  it('não deve enviar token para serviços externos', () => {
    const httpClient = TestBed.inject(HttpClient);
    const externalUrl = 'https://viacep.com.br/ws/01001000/json/';

    httpClient.get(externalUrl).subscribe();

    const request = http.expectOne(externalUrl);

    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(tokenAuthMock.getAccessToken).not.toHaveBeenCalled();

    request.flush({});
  });

  it('não deve adicionar token quando não existe sessão', () => {
    tokenAuthMock.getAccessToken.mockReturnValue(null);

    const httpClient = TestBed.inject(HttpClient);

    httpClient.get(apiUrl).subscribe();

    const request = http.expectOne(apiUrl);

    expect(request.request.headers.has('Authorization')).toBe(false);

    request.flush({});
  });

  it('não deve adicionar token quando a sessão está expirada', () => {
    tokenAuthMock.checkToken.mockReturnValue(false);

    const httpClient = TestBed.inject(HttpClient);

    httpClient.get(apiUrl).subscribe();

    const request = http.expectOne(apiUrl);

    expect(request.request.headers.has('Authorization')).toBe(false);

    request.flush({});
  });

  it('não deve substituir um Authorization já informado', () => {
    const httpClient = TestBed.inject(HttpClient);

    httpClient
      .get(apiUrl, {
        headers: new HttpHeaders({
          Authorization: 'Bearer custom-token',
        }),
      })
      .subscribe();

    const request = http.expectOne(apiUrl);

    expect(request.request.headers.get('Authorization')).toBe('Bearer custom-token');

    request.flush({});
  });
});
