import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { environment } from '../../../environments/environment';
import { ApiSessionService } from '../services/auth/api-session.service';
import { Auth } from '../services/auth/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let session: ApiSessionService;
  let router: Router;

  const authMock = {
    logout: vi.fn(),
  };

  const apiUrl = `${environment.apiUrl}/products`;

  beforeEach(() => {
    sessionStorage.clear();
    authMock.logout.mockReset();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Auth, useValue: authMock },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    session = TestBed.inject(ApiSessionService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('deve adicionar o Bearer token nas requisições da API', () => {
    session.setSession({
      accessToken: 'jwt-real-example',
      user: {
        id: 'user-1',
        name: 'João',
        email: 'joao@example.com',
        role: 'CUSTOMER',
      },
    });

    http.get(apiUrl).subscribe();

    const request = httpTesting.expectOne(apiUrl);

    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-real-example');

    request.flush({});
  });

  it('não deve adicionar token ao endpoint público de login Google', () => {
    session.setSession({
      accessToken: 'jwt-real-example',
      user: {
        id: 'user-1',
        name: 'João',
        email: 'joao@example.com',
        role: 'CUSTOMER',
      },
    });

    const googleUrl = `${environment.apiUrl}/auth/google`;

    http.post(googleUrl, { idToken: 'google-token' }).subscribe();

    const request = httpTesting.expectOne(googleUrl);

    expect(request.request.headers.has('Authorization')).toBe(false);

    request.flush({});
  });

  it('não deve enviar o token para serviços externos', () => {
    session.setSession({
      accessToken: 'jwt-real-example',
      user: {
        id: 'user-1',
        name: 'João',
        email: 'joao@example.com',
        role: 'CUSTOMER',
      },
    });

    const externalUrl = 'https://example.com/resource';

    http.get(externalUrl).subscribe();

    const request = httpTesting.expectOne(externalUrl);

    expect(request.request.headers.has('Authorization')).toBe(false);

    request.flush({});
  });

  it('deve encerrar a sessão e redirecionar ao receber HTTP 401', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    http.get(apiUrl).subscribe({
      error: () => undefined,
    });

    const request = httpTesting.expectOne(apiUrl);

    request.flush({ message: 'Não autorizado' }, { status: 401, statusText: 'Unauthorized' });

    expect(authMock.logout).toHaveBeenCalledOnce();
    expect(navigateSpy).toHaveBeenCalledWith(['/login'], {
      queryParams: {
        returnUrl: '/',
      },
    });
  });
});
