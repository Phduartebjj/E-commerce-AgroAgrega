import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  NETWORK_ERROR_MESSAGE,
  networkErrorInterceptor,
} from '../interceptors/network-error.interceptor';
import { ApiHealthService } from './api-health.service';

describe('ApiHealthService', () => {
  let service: ApiHealthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([networkErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(ApiHealthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta o endpoint versionado e interpreta a resposta de sucesso da API', () => {
    let result: { status: string; message: string } | undefined;
    service.check().subscribe((health) => (result = health));

    const request = http.expectOne(service.healthUrl);
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      data: 'The server is running and healthy.',
    });

    expect(result).toEqual({
      status: 'healthy',
      message: 'The server is running and healthy.',
    });
  });

  it('usa a mensagem da resposta de erro padronizada pela API', () => {
    let result: { status: string; message: string } | undefined;
    service.check().subscribe((health) => (result = health));

    http.expectOne(service.healthUrl).flush(
      {
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'API temporariamente indisponível.',
          details: null,
        },
      },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(result).toEqual({
      status: 'unhealthy',
      message: 'API temporariamente indisponível.',
    });
  });

  it('retorna a mensagem do interceptor para falha de conexão', () => {
    let result: { status: string; message: string } | undefined;
    service.check().subscribe((health) => (result = health));

    http.expectOne(service.healthUrl).error(new ProgressEvent('error'));

    expect(result).toEqual({
      status: 'unhealthy',
      message: NETWORK_ERROR_MESSAGE,
    });
  });

  it('marca como indisponível uma resposta de sucesso malformada', () => {
    let result: { status: string; message: string } | undefined;
    service.check().subscribe((health) => (result = health));

    http.expectOne(service.healthUrl).flush({ success: true, data: null });

    expect(result).toEqual({
      status: 'unhealthy',
      message: 'A API retornou uma resposta de saúde inválida.',
    });
  });
});
