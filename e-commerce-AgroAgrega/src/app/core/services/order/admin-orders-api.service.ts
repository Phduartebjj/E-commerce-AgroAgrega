import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import type { ApiSuccessResponse } from '@core/models/api-response.model';
import { environment } from '../../../../environments/environment';

export type AdminOrderStatusApi = 'PENDING' | 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

export interface AdminOrderApiRecord {
  _id: string;
  status: AdminOrderStatusApi;
  createdAt: string;
  totalCents: number;
  items: Array<{ quantity: number }>;
  shippingAddress: {
    fullName: string;
  };
}

export interface AdminOrdersPage {
  items: AdminOrderApiRecord[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminOrdersQuery {
  page: number;
  limit: number;
  status?: AdminOrderStatusApi;
}

@Injectable({ providedIn: 'root' })
export class AdminOrdersApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl.replace(/\/+$/, '')}/admin/orders`;

  listOrders(query: AdminOrdersQuery): Observable<AdminOrdersPage> {
    let params = new HttpParams().set('page', String(query.page)).set('limit', String(query.limit));

    if (query.status) {
      params = params.set('status', query.status);
    }

    return this.http
      .get<ApiSuccessResponse<AdminOrdersPage>>(this.url, { params })
      .pipe(map((response) => response.data));
  }

  updateStatus(orderId: string, status: AdminOrderStatusApi): Observable<AdminOrderApiRecord> {
    return this.http
      .patch<ApiSuccessResponse<AdminOrderApiRecord>>(
        `${this.url}/${encodeURIComponent(orderId)}/status`,
        { status },
      )
      .pipe(map((response) => response.data));
  }
}
