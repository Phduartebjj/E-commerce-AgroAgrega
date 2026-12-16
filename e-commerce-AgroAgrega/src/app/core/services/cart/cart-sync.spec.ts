import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { map, of } from 'rxjs';
import { CouponService } from '../coupon/coupon.service';
import { environment } from '../../../../environments/environment';
import { Auth } from '../auth/auth.service';
import { TokenAuth } from '../auth/token.service';
import { Cart } from './cart.service';

describe('Cart synchronization', () => {
  const url = environment.apiUrl + '/cart';
  const key = 'my-storage-cart-guest';
  const product = { id: 'a'.repeat(24), title: 'Sensor', images: [], priceCents: 1234 };
  const response = (quantity: number) => ({
    success: true,
    data: { items: [{ product, quantity }] },
  });
  const user = signal<string | null>(null);
  let http: HttpTestingController;
  let cart: Cart;

  beforeEach(() => {
    user.set(null);
    sessionStorage.removeItem(key);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: Auth,
          useValue: { currentUserId: user, ensureSession: () => of(true) },
        },
        { provide: TokenAuth, useValue: { getAccessToken: () => 'token' } },
        {
          provide: CouponService,
          useFactory: (client: HttpClient) => ({
            day: () => '2026-12-16',
            refresh: () => undefined,
            validate: (code: string) =>
              client
                .post<{
                  data: {
                    code: string;
                    discountPercent: number;
                    discountCents: number;
                  };
                }>(environment.apiUrl + '/coupons/validate', { code })
                .pipe(map(({ data }) => data)),
          }),
          deps: [HttpClient],
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    cart = TestBed.inject(Cart);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(key);
  });

  it('merges once on login and saves subsequent edits in order', () => {
    sessionStorage.setItem(key, JSON.stringify([{ product, quantity: 2 }]));
    TestBed.tick();
    user.set('buyer');
    TestBed.tick();
    const merge = http.expectOne({ method: 'POST', url: url + '/merge' });
    expect(merge.request.body).toEqual({ items: [{ productId: product.id, quantity: 2 }] });
    expect(sessionStorage.getItem(key)).toBeTruthy();
    merge.flush(response(5));
    TestBed.tick();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(cart.subtotal()).toBeCloseTo(61.7);
    http.expectNone(url);
    cart.setItemQuantity(product.id, 6);
    TestBed.tick();
    const put = http.expectOne({ method: 'PUT', url });
    cart.cleanCartItem();
    TestBed.tick();
    http.expectNone(url);
    put.flush(response(6));
    expect(cart.isEmpty()).toBe(true);
    const clear = http.expectOne({ method: 'PUT', url });
    expect(clear.request.body).toEqual({ items: [] });
    clear.flush({ success: true, data: { items: [] } });
  });

  it('loads the server cart on a new device without overwriting it', () => {
    user.set('buyer');
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush(response(3));
    TestBed.tick();
    expect(cart.totalCartItens()).toBe(3);
    user.set(null);
    TestBed.tick();
    expect(cart.isEmpty()).toBe(true);
  });

  it('waits for the initial account cart load before syncing and validating a coupon', () => {
    user.set('buyer');
    TestBed.tick();

    let completed = false;
    cart.validateAndApplyCoupon('BEMVINDO10').subscribe({
      complete: () => {
        completed = true;
      },
    });

    const load = http.expectOne({ method: 'GET', url });
    http.expectNone({ method: 'PUT', url });
    http.expectNone({
      method: 'POST',
      url: environment.apiUrl + '/coupons/validate',
    });

    load.flush(response(3));
    TestBed.tick();

    const save = http.expectOne({ method: 'PUT', url });
    expect(save.request.body.items).toEqual([
      { productId: product.id, quantity: 3 },
    ]);
    http.expectNone({
      method: 'POST',
      url: environment.apiUrl + '/coupons/validate',
    });

    save.flush(response(3));
    TestBed.tick();

    const validation = http.expectOne({
      method: 'POST',
      url: environment.apiUrl + '/coupons/validate',
    });
    expect(validation.request.body).toEqual({ code: 'BEMVINDO10' });
    validation.flush({
      success: true,
      data: {
        code: 'BEMVINDO10',
        discountPercent: 10,
        discountCents: 370,
      },
    });
    TestBed.tick();

    expect(completed).toBe(true);
    expect(cart.coupon()).toEqual({
      code: 'BEMVINDO10',
      discountPercentage: 10,
    });
  });

  it('does not save or validate a coupon when the initial account cart load fails', () => {
    user.set('buyer');
    TestBed.tick();

    let validationError: unknown;
    cart.validateAndApplyCoupon('BEMVINDO10').subscribe({
      error: (error: unknown) => {
        validationError = error;
      },
    });

    http
      .expectOne({ method: 'GET', url })
      .flush({}, { status: 503, statusText: 'Offline' });

    expect(validationError).toBeDefined();
    expect(cart.syncFailed()).toBe(true);
    http.expectNone({ method: 'PUT', url });
    http.expectNone({
      method: 'POST',
      url: environment.apiUrl + '/coupons/validate',
    });
  });

  it('resolves a bundled product before merge and preserves additions during login', () => {
    sessionStorage.setItem(
      key,
      JSON.stringify([{ product: { ...product, id: 'local' }, quantity: 2 }]),
    );
    user.set('buyer');
    TestBed.tick();
    http
      .expectOne((req) => req.url === environment.apiUrl + '/products')
      .flush({ success: true, data: { items: [product] } });
    const merge = http.expectOne(url + '/merge');
    expect(merge.request.body.items[0].productId).toBe(product.id);
    cart.addCartItem({
      ...product,
      price: 12.34,
      category: 'Ferramentas',
      rating: 5,
      description: '',
    });
    TestBed.tick();
    merge.flush(response(3));
    TestBed.tick();
    const put = http.expectOne({ method: 'PUT', url });
    expect(put.request.body.items[0].quantity).toBe(4);
    put.flush(response(4));
  });

  it('keeps the guest copy when synchronization fails', () => {
    sessionStorage.setItem(key, JSON.stringify([{ product, quantity: 2 }]));
    user.set('buyer');
    TestBed.tick();
    http.expectOne(url + '/merge').flush({}, { status: 503, statusText: 'Offline' });
    http.expectOne({ method: 'GET', url }).flush(response(1));
    TestBed.tick();
    expect(cart.totalCartItens()).toBe(1);
    expect(cart.syncFailed()).toBe(true);
    expect(sessionStorage.getItem(key)).toBeTruthy();
  });
});
