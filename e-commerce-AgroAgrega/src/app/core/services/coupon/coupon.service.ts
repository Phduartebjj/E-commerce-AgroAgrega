import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  computed,
  DestroyRef,
  inject,
  Injectable,
  makeStateKey,
  NgZone,
  Injector,
  PLATFORM_ID,
  signal,
  TransferState,
} from '@angular/core';
import { COUPON_TIME_ZONE, couponDateKey, dailyCoupons } from '@core/data/coupons';
import { HttpClient } from '@angular/common/http';
import { map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';
import { Auth } from '../auth/auth.service';
import { CouponModel } from '@models/coupon';

interface CouponPreview {
  code: string;
  discountPercent: number;
  discountCents: number;
}

export type ValidatedCoupon = CouponModel & { discountCents: number };

const COUPON_DATE_STATE = makeStateKey<string>('coupon-catalog-date');
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: COUPON_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

@Injectable({ providedIn: 'root' })
export class CouponService {
  private readonly injector = inject(Injector);
  private readonly auth = inject(Auth);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  private readonly transferState = inject(TransferState);
  private readonly catalogDate = signal(
    new Date(this.transferState.get(COUPON_DATE_STATE, new Date().toISOString())),
  );
  private refreshTimer?: ReturnType<typeof setTimeout>;

  readonly day = computed(() => couponDateKey(this.catalogDate()));
  readonly coupons = computed(() => dailyCoupons(this.catalogDate()));
  readonly dateLabel = computed(() =>
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: COUPON_TIME_ZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(this.catalogDate()),
  );

  constructor() {
    if (!this.browser) {
      this.transferState.set(COUPON_DATE_STATE, this.catalogDate().toISOString());
      return;
    }

    afterNextRender(() => {
      this.transferState.remove(COUPON_DATE_STATE);
      this.refresh();
      // Refresh suspended tabs immediately when the visitor returns.
      this.zone.runOutsideAngular(() => {
        this.document.addEventListener('visibilitychange', this.onVisibilityChange);
        this.document.defaultView?.addEventListener('focus', this.onFocus);
      });
    });

    this.destroyRef.onDestroy(() => {
      clearTimeout(this.refreshTimer);
      this.document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.document.defaultView?.removeEventListener('focus', this.onFocus);
    });
  }

  refresh(): void {
    const now = new Date();
    if (couponDateKey(now) !== this.day()) {
      this.zone.run(() => this.catalogDate.set(now));
    }
    if (this.browser) this.scheduleRefresh(now);
  }

  validate(input: string) {
    this.refresh();
    if (!this.auth.currentUserId()) {
      return throwError(() => new Error('Entre na sua conta para aplicar um cupom.'));
    }
    const code = input.trim().toUpperCase();
    const validOn = this.day();
    return this.injector
      .get(HttpClient)
      .post<ApiSuccessResponse<CouponPreview>>(environment.apiUrl + '/coupons/validate', { code })
      .pipe(
        map(({ data }): ValidatedCoupon => ({
          code,
          discountPercentage: data.discountPercent,
          discountCents: data.discountCents,
          ...(code.includes('-') ? { campaignCode: data.code, validOn } : {}),
        })),
      );
  }

  membership() {
    return this.injector
      .get(HttpClient)
      .get<ApiSuccessResponse<{ agroPlus?: { active: boolean }; agro20UsedAt?: string }>>(
        environment.apiUrl + '/auth/me',
      )
      .pipe(map(({ data }) => ({
        active: data.agroPlus?.active === true,
        used: Boolean(data.agro20UsedAt),
      })));
  }

  redeemDemoAgro20(code: string) {
    return this.injector.get(HttpClient).post<ApiSuccessResponse<CouponPreview>>(
      environment.apiUrl + '/coupons/agro20/redeem', { code },
    );
  }

  activateAgroPlus() {
    return this.injector
      .get(HttpClient)
      .post<ApiSuccessResponse<{ active: boolean; activatedAt: string }>>(
        environment.apiUrl + '/users/me/agro-plus',
        {},
      )
      .pipe(map(({ data }) => data.active));
  }

  private readonly onFocus = () => this.refresh();
  private readonly onVisibilityChange = () => {
    if (this.document.visibilityState === 'visible') this.refresh();
  };

  private scheduleRefresh(now: Date): void {
    clearTimeout(this.refreshTimer);
    const parts = timeFormatter.formatToParts(now);
    const part = (name: string) => Number(parts.find((item) => item.type === name)!.value);
    const untilMidnight =
      (24 * 3600 - part('hour') * 3600 - part('minute') * 60 - part('second')) * 1000 -
      now.getMilliseconds();
    // A minute check also catches system-clock changes; the last tick targets midnight.
    this.zone.runOutsideAngular(() => {
      this.refreshTimer = setTimeout(() => this.refresh(), Math.min(60_000, untilMidnight + 25));
    });
  }
}
