import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { environment } from '../../../../environments/environment';
import { GoogleAuthService } from './google-auth.service';

describe('GoogleAuthService', () => {
  let service: GoogleAuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(GoogleAuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('deve enviar o ID token para o endpoint Google', () => {
    const idToken = 'google-id-token';

    const response = {
      success: true as const,
      data: {
        accessToken: 'backend-access-token',
        user: {
          id: 'user-123',
          name: 'Usuário de Teste',
          email: 'teste@agro.com',
          role: 'USER',
          avatarPreset: 'default',
        },
      },
    };

    service.login(idToken).subscribe((result) => {
      expect(result).toEqual(response);
      expect(result.data.accessToken).toBe('backend-access-token');
    });

    const request = httpMock.expectOne(`${environment.apiUrl.replace(/\/$/, '')}/auth/google`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ idToken });

    request.flush(response);
  });

  it('deve propagar erros retornados pela API', () => {
    let receivedError: unknown;

    service.login('invalid-token').subscribe({
      error: (error: unknown) => {
        receivedError = error;
      },
    });

    const request = httpMock.expectOne(`${environment.apiUrl.replace(/\/$/, '')}/auth/google`);

    request.flush(
      {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Token inválido.',
          details: null,
        },
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(receivedError).toBeTruthy();
  });
});
