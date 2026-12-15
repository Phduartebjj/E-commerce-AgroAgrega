import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../../environments/environment';
import { AdminOrdersApiService } from './admin-orders-api.service';

describe('AdminOrdersApiService', () => {
  let service: AdminOrdersApiService;
  let http: HttpTestingController;

  const url = `${environment.apiUrl.replace(/\/+$/, '')}/admin/orders`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AdminOrdersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista pedidos com paginação e filtro de status', () => {
    const data = {
      items: [{
        _id: 'order-1',
        status: 'PENDING' as const,
        createdAt: '2026-12-14T12:00:00.000Z',
        totalCents: 15000,
        items: [{ quantity: 2 }],
        shippingAddress: { fullName: 'Cliente' },
      }],
      total: 21,
      page: 2,
      limit: 20,
    };

    let result: unknown;

    service.listOrders({ page: 2, limit: 20, status: 'PENDING' }).subscribe((value) => {
      result = value;
    });

    const request = http.expectOne((item) => item.url === url);

    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.get('status')).toBe('PENDING');

    request.flush({ success: true, data });
    expect(result).toEqual(data);
  });

  it('atualiza o status usando PATCH e o contrato da API', () => {
    const updated = {
      _id: 'order-1',
      status: 'CONFIRMED' as const,
      createdAt: '2026-12-14T12:00:00.000Z',
      totalCents: 15000,
      items: [{ quantity: 2 }],
      shippingAddress: { fullName: 'Cliente' },
    };

    let result: unknown;

    service.updateStatus('order-1', 'CONFIRMED').subscribe((value) => {
      result = value;
    });

    const request = http.expectOne(`${url}/order-1/status`);

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'CONFIRMED' });

    request.flush({ success: true, data: updated });
    expect(result).toEqual(updated);
  });
});
