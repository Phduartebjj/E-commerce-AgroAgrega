import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { Auth } from '../auth/auth.service';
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
        { provide: Auth, useValue: { currentUserId: user } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    cart = TestBed.inject(Cart);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(key);
  });

  it('keeps guest items across refreshes without granting a local discount', () => {
    TestBed.tick();
    cart.addCartItem({
      ...product,
      price: 12.34,
      category: 'Ferramentas',
      rating: 5,
      description: '',
    });
    TestBed.tick();
    expect(JSON.parse(sessionStorage.getItem(key)!)[0].product.id).toBe(product.id);
    cart.applyCoupon('BEMVINDO10');
    expect(cart.coupon()).toBeNull();
    expect(cart.couponError()).toContain('Entre na sua conta');
    http.expectNone(environment.apiUrl + '/coupons/validate');
  });

  it('waits for PUT and uses server cents, including after edits', () => {
    user.set('buyer');
    TestBed.tick();
    http.expectOne(url).flush(response(1));
    cart.setItemQuantity(product.id, 2);
    cart.applyCoupon('  agro20  ');
    const validate = environment.apiUrl + '/coupons/validate';
    http.expectNone(validate);
    TestBed.tick();
    http.expectOne({ method: 'PUT', url }).flush(response(2));
    const preview = http.expectOne({ method: 'POST', url: validate });
    expect(preview.request.body).toEqual({ code: 'AGRO20' });
    preview.flush({
      success: true,
      data: { code: 'AGRO20', discountPercent: 20, discountCents: 493 },
    });
    expect(cart.selectedCouponDiscount()).toBe(4.93);
    cart.setItemQuantity(product.id, 3);
    TestBed.tick();
    expect(cart.coupon()).toBeNull();
    http.expectOne(url).flush(response(3));
    http
      .expectOne(validate)
      .flush(
        { success: false, error: { code: 'COUPON_EXPIRED', message: 'Cupom vencido.' } },
        { status: 422, statusText: 'Expired' },
      );
    expect(cart.couponError()).toBe('Cupom vencido.');
    expect(cart.discountValue()).toBe(0);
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
