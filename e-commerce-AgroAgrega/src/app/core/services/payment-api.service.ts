import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { map, Observable, throwError, timeout } from 'rxjs';

import type { ApiSuccessResponse } from '@core/models/api-response.model';

export const PAYMENT_API_URL = new InjectionToken<string>('PAYMENT_API_URL', {
  providedIn: 'root',
  factory: () => '',
});

export interface PaymentResponse {
  preferenceId: string;
  init_point: string;
}

@Injectable({
  providedIn: 'root',
})
export class PaymentApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(PAYMENT_API_URL).replace(/\/+$/, '');

  readonly enabled = Boolean(this.apiUrl);

  createPreference(orderId: string): Observable<PaymentResponse> {
    if (!this.enabled) {
      return throwError(
        () => new Error('Pagamento externo não configurado.'),
      );
    }

    return this.http
      .post<ApiSuccessResponse<PaymentResponse>>(
        `${this.apiUrl}/${encodeURIComponent(orderId)}`,
        {},
      )
      .pipe(
        timeout(15000),
        map(({ success, data }) => {
          if (
            success !== true ||
            typeof data?.preferenceId !== 'string' ||
            typeof data.init_point !== 'string' ||
            new URL(data.init_point).protocol !== 'https:'
          ) {
            throw new Error('Resposta inválida ao iniciar o pagamento.');
          }

          return data;
        }),
      );
  }
}
