import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { PasswordRecoveryService } from './password-recovery.service';

describe('PasswordRecoveryService', () => {
  let service: PasswordRecoveryService;
  let http: HttpTestingController;

  const apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/auth`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(PasswordRecoveryService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('solicita recuperação de senha com o e-mail informado', async () => {
    const resultPromise = firstValueFrom(service.requestPasswordReset('teste@agro.com'));

    const request = http.expectOne(`${apiUrl}/forgot-password`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: 'teste@agro.com',
    });

    request.flush({
      success: true,
      data: {
        message:
          'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
      },
    });

    const result = await resultPromise;

    expect(result.success).toBe(true);
    expect(result.data.message).toContain('Se o e-mail estiver cadastrado');
  });

  it('envia o token e a nova senha para redefinição', async () => {
    const token = 'a'.repeat(64);
    const password = 'NovaSenha123';

    const resultPromise = firstValueFrom(service.resetPassword(token, password));

    const request = http.expectOne(`${apiUrl}/reset-password`);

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

    const result = await resultPromise;

    expect(result.success).toBe(true);
    expect(result.data.message).toBe('Senha redefinida com sucesso.');
  });
});
