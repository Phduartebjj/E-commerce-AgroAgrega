import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { findAvailableCoupon } from '@core/data/coupons';
import { CouponService } from './coupon.service';

export function mockCouponPreview(subtotal: () => number) {
  const service = TestBed.inject(CouponService);
  vi.spyOn(service, 'validate').mockImplementation((code) => {
    service.refresh();
    const coupon = findAvailableCoupon(code);
    if (!coupon) return throwError(() => new Error('Cupom inválido.'));
    return of({ ...coupon, discountCents: Math.round(subtotal() * coupon.discountPercentage) });
  });
}
