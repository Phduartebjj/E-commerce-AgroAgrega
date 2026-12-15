import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ProductModel } from '@models/product';
import { CartItemModel } from '@models/cartItem';
import { Cart } from '../../../core/services/cart/cart.service';
import { Auth } from '../../../core/services/auth/auth.service';
import { environment } from '../../../../environments/environment';
import { OfferProductCardComponent } from './offer-product-card';

describe('OfferProductCardComponent', () => {
  let fixture: ComponentFixture<OfferProductCardComponent>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/users/me/favorites`;
  const userId = signal<string | null>(null);
  const items = signal<CartItemModel[]>([]);
  const loggedIn = vi.fn(() => true);
  const addCartItem = vi.fn((product: ProductModel) => items.set([{ product, quantity: 1 }]));
  const product: ProductModel = {
    id: '665f12345678901234567892',
    title: 'Pulverizador costal',
    category: 'Ferramentas',
    description: '',
    images: ['assets/images/generated-products/product-041.webp'],
    price: 479.2,
    originalPrice: 599,
    rating: 4.6,
    flashOffer: true,
    flashOfferDiscount: 20,
  };
  const saved = {
    id: product.id,
    title: product.title,
    category: product.category,
    priceCents: 47920,
    images: product.images,
  };
  const productUrl = `${url}/${product.id}`;
  const expectRequest = (method: string, requestUrl = url) =>
    vi.waitFor(() => http.expectOne({ method, url: requestUrl }));

  beforeEach(async () => {
    items.set([]);
    userId.set(null);
    loggedIn.mockReturnValue(true);
    addCartItem.mockClear();
    await TestBed.configureTestingModule({
      imports: [OfferProductCardComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Cart, useValue: { getCartItems: () => items, addCartItem } },
        { provide: Auth, useValue: { isLoggedIn: loggedIn, currentUserId: userId } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OfferProductCardComponent);
    fixture.componentRef.setInput('product', product);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('adds the current offer price to the cart without applying the discount twice', () => {
    const card = fixture.componentInstance;
    expect(card.savings()).toBeCloseTo(119.8);
    expect(card.installment()).toBe(47.92);
    expect(card.discount()).toBe(20);
    fixture.nativeElement.querySelector('.offer-card__add').click();
    expect(addCartItem).toHaveBeenCalledWith(product);
    expect(items()[0].product.price).toBe(479.2);
    expect(card.inCart()).toBe(true);
  });

  it('loads and toggles favorites through the API across login sessions', async () => {
    const card = fixture.componentInstance;
    userId.set('user-1');
    TestBed.tick();
    (await expectRequest('GET')).flush({ success: true, data: [] });

    card.toggleFavorite();
    (await expectRequest('POST', productUrl)).flush({ success: true, data: [saved] });
    await vi.waitFor(() => expect(card.favorites.isFavorite(product.id)).toBe(true));
    userId.set(null);
    TestBed.tick();
    expect(card.favorites.count()).toBe(0);

    userId.set('user-1');
    TestBed.tick();
    (await expectRequest('GET')).flush({ success: true, data: [saved] });
    await vi.waitFor(() => expect(card.favorites.isFavorite(product.id)).toBe(true));

    card.toggleFavorite();
    (await expectRequest('DELETE', productUrl)).flush({ success: true, data: [] });
    await vi.waitFor(() => expect(card.favorites.count()).toBe(0));
  });

  it('sends two quick toggles in the order they were clicked', async () => {
    const card = fixture.componentInstance;
    userId.set('user-1');
    TestBed.tick();
    (await expectRequest('GET')).flush({ success: true, data: [] });

    card.toggleFavorite();
    card.toggleFavorite();
    const add = await expectRequest('POST', productUrl);
    http.expectNone(productUrl);
    add.flush({ success: true, data: [saved] });

    (await expectRequest('DELETE', productUrl)).flush({ success: true, data: [] });
    await vi.waitFor(() => expect(card.favorites.count()).toBe(0));
  });

  it('ignores a response from the previous account', async () => {
    const card = fixture.componentInstance;
    userId.set('user-1');
    TestBed.tick();
    const previous = await expectRequest('GET');

    userId.set('user-2');
    TestBed.tick();
    (await expectRequest('GET')).flush({ success: true, data: [] });
    previous.flush({ success: true, data: [saved] });
    await Promise.resolve();
    expect(card.favorites.count()).toBe(0);
  });

  it('directs guests to login before saving a favorite', () => {
    loggedIn.mockReturnValue(false);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.toggleFavorite();
    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(fixture.componentInstance.favorites.count()).toBe(0);
  });
});
