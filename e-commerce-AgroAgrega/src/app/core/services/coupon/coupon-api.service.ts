import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiErrorResponse, ApiSuccessResponse } from '../../models/api-response.model';

export interface CouponValidation {
  code: string;
  discountPercent: number;
  discountCents: number;
}

const COUPON_ERRORS: Record<string, string> = {
  COUPON_NOT_FOUND: 'Cupom inválido ou indisponível.',
  COUPON_EXPIRED: 'Este cupom está fora do período de validade.',
  COUPON_MEMBERS_ONLY: 'Cupom exclusivo para membros Agro+.',
};

export function couponErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401) return 'Entre na sua conta para usar cupons.';
    const code = (error.error as ApiErrorResponse | null)?.error?.code;
    if (code && COUPON_ERRORS[code]) return COUPON_ERRORS[code];
    if (error.status === 400) return COUPON_ERRORS['COUPON_NOT_FOUND'];
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Não foi possível validar o cupom agora. Tente novamente.';
}

@Injectable({ providedIn: 'root' })
export class CouponApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/coupons/validate`;

  validate(code: string): Observable<CouponValidation> {
    return this.http.post<ApiSuccessResponse<CouponValidation>>(this.url, { code }).pipe(
      map((response) => response.data),
      catchError((error: unknown) => throwError(() => new Error(couponErrorMessage(error)))),
    );
  }
}
