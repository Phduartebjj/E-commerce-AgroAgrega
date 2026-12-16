import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../../environments/environment';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CouponService, type CouponValidationResult } from './coupon.service';

describe('CouponService', () => {
  let http: HttpTestingController | undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-14T02:59:58Z'));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    http?.verify();
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('renews the catalog automatically at midnight in Brasília', () => {
    const service = TestBed.inject(CouponService);
    service.refresh();
    const previousCodes = service.coupons().map((coupon) => coupon.code);
    vi.advanceTimersByTime(1900);
    expect(service.day()).toBe('2026-10-13');
    vi.advanceTimersByTime(200);
    expect(service.day()).toBe('2026-10-14');
    expect(service.dateLabel()).toBe('14/10/2026');
    expect(service.coupons()).toHaveLength(12);
    expect(service.coupons().every((coupon) => !previousCodes.includes(coupon.code))).toBe(true);
  });

  it('validates coupon codes through the backend API', () => {
    const service = TestBed.inject(CouponService);
    http = TestBed.inject(HttpTestingController);
    let result: CouponValidationResult | undefined;

    service.validate('BEMVINDO10-20261015').subscribe((data) => {
      result = data;
    });

    const request = http!.expectOne(`${environment.apiUrl}/coupons/validate`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ code: 'BEMVINDO10-20261015' });

    request.flush({
      success: true,
      data: {
        code: 'BEMVINDO10',
        discountPercent: 10,
        discountCents: 2500,
      },
    });

    expect(result).toEqual({
      code: 'BEMVINDO10',
      discountPercent: 10,
      discountCents: 2500,
    });
  });

  it('starts with the server date for hydration, then refreshes stale prerendered coupons', () => {
    TestBed.inject(TransferState).set(
      makeStateKey<string>('coupon-catalog-date'),
      '2026-10-01T12:00:00Z',
    );
    const service = TestBed.inject(CouponService);
    expect(service.day()).toBe('2026-10-01');
    service.refresh();
    expect(service.day()).toBe('2026-10-13');
  });

  it('cleans up the refresh timer when destroyed', () => {
    const service = TestBed.inject(CouponService);
    service.refresh();
    const refresh = vi.spyOn(service, 'refresh');
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(120_000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('does not schedule timers during server rendering', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const service = TestBed.inject(CouponService);
    service.refresh();
    expect(service.coupons()).toHaveLength(12);
    expect(vi.getTimerCount()).toBe(0);
  });
});
