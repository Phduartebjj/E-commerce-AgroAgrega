import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { map, Observable, throwError, timeout } from 'rxjs';
import type { ApiSuccessResponse } from '@core/models/api-response.model';
import type { AddressModel } from '@models/address.model';
import type { ShippingOptionId } from '@models/shipping';
import { environment } from '../../../environments/environment';

export const PAYMENT_API_URL = new InjectionToken<string>('PAYMENT_API_URL', {
  providedIn: 'root',
  factory: () => '',
});

export interface PaymentResponse {
  preferenceId: string;
  init_point: string;
}

export type ApiPaymentMethod = 'PIX' | 'BOLETO' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'MERCADO_PAGO';

export interface CreateOrderApiRequest {
  items: Array<{ productId: string; quantity: number }>;
  shippingAddress: Omit<AddressModel, 'id'>;
  shippingOption: ShippingOptionId;
  couponCode?: string;
  paymentMethod: ApiPaymentMethod;
}

export interface CreatedOrderApiResponse {
  _id: string;
}

@Injectable({
  providedIn: 'root',
})
export class PaymentApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(PAYMENT_API_URL).replace(/\/+$/, '');
  private readonly ordersUrl = `${environment.apiUrl.replace(/\/+$/, '')}/orders`;
  readonly enabled = Boolean(this.apiUrl);

  createOrder(payload: CreateOrderApiRequest): Observable<CreatedOrderApiResponse> {
    return this.http.post<ApiSuccessResponse<CreatedOrderApiResponse>>(this.ordersUrl, payload)
      .pipe(timeout(15000), map(({ success, data }) => {
        if (success !== true || typeof data?._id !== 'string') {
          throw new Error('Resposta inválida ao criar o pedido.');
        }
        return data;
      }));
  }

  createPreference(orderId: string): Observable<PaymentResponse> {
    if (!this.enabled) {
      return throwError(() => new Error('Pagamento externo não configurado.'));
    }

    return this.http.post<ApiSuccessResponse<PaymentResponse>>(
      `${this.apiUrl}/${encodeURIComponent(orderId)}`, {},
    ).pipe(timeout(15000), map(({ success, data }) => {
      if (success !== true || typeof data?.preferenceId !== 'string' ||
          typeof data.init_point !== 'string' || new URL(data.init_point).protocol !== 'https:') {
        throw new Error('Resposta inválida ao iniciar o pagamento.');
      }
      return data;
    }));
  }
}
