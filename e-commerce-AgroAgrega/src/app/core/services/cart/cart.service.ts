import {
  computed,
  effect,
  Injector,
  untracked,
  Injectable,
  signal,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { CartItemModel } from '../../../models/cartItem';
import { isPlatformBrowser } from '@angular/common';
import { ProductModel } from '../../../models/product';
import { CouponService, type CouponValidationResult } from '../coupon/coupon.service';
import { CouponModel } from '@models/coupon';
import {
  Subject,
  EMPTY,
  map,
  catchError,
  concatMap,
  Observable,
  Subscriber,
  switchMap,
  tap,
  throwError,
  of,
  ReplaySubject,
} from 'rxjs';
import { TokenAuth } from '../auth/token.service';
import { CartApi } from './cart-api.service';
import { Auth } from '../auth/auth.service';

interface CartWrite {
  items: CartItemModel[];
  response?: Subscriber<CartItemModel[]>;
}
@Injectable({
  providedIn: 'root',
})
export class Cart {
  private readonly guestCartKey = 'my-storage-cart-guest';
  private platformId = inject(PLATFORM_ID);
  private readonly keyStorage = 'my-storage-cart';
  private cartItems = signal<CartItemModel[]>([]);
  private selectedProductIds = signal<string[] | null>(null);
  private readonly couponCatalog = inject(CouponService);
  private readonly appliedCoupon = signal<CouponModel | null>(null);
  readonly coupon = computed(() => {
    const coupon = this.appliedCoupon();
    return coupon?.validOn && coupon.validOn !== this.couponCatalog.day() ? null : coupon;
  });
  readonly couponExpired = computed(() => Boolean(this.appliedCoupon() && !this.coupon()));
  private readonly auth = inject(Auth);
  private readonly token = inject(TokenAuth);
  private readonly injector = inject(Injector);
  readonly syncFailed = signal(false);
  readonly couponValidationError = signal<unknown | null>(null);
  private writes?: Subject<CartWrite>;
  private received?: CartItemModel[];
  private loading = false;
  private loadReady?: ReplaySubject<void>;
  private initialLoadFailed = false;

  getCartItems() {
    return this.cartItems.asReadonly();
  }

  readonly selectedCartItems = computed(() => {
    const selectedIds = this.selectedProductIds();
    const items = this.cartItems();

    if (selectedIds === null) {
      return items;
    }

    const selection = new Set(selectedIds);
    return items.filter((item) => selection.has(item.product.id));
  });

  readonly selectedItemsCount = computed(() =>
    this.selectedCartItems().reduce((total, item) => total + item.quantity, 0),
  );

  readonly selectedSubtotal = computed(() =>
    this.selectedCartItems().reduce((total, item) => total + item.product.price * item.quantity, 0),
  );

  readonly selectedOriginalSubtotal = computed(() =>
    this.selectedCartItems().reduce(
      (total, item) => total + (item.product.originalPrice ?? item.product.price) * item.quantity,
      0,
    ),
  );

  readonly selectedProductDiscount = computed(() =>
    Math.max(0, this.selectedOriginalSubtotal() - this.selectedSubtotal()),
  );

  readonly selectedCouponDiscount = computed(() => {
    const coupon = this.coupon();
    return coupon ? (this.selectedSubtotal() * coupon.discountPercentage) / 100 : 0;
  });

  readonly selectedTotal = computed(() =>
    Math.max(0, this.selectedSubtotal() - this.selectedCouponDiscount()),
  );

  readonly selectedPixDiscount = computed(() => this.selectedTotal() * 0.1);

  readonly selectedPixTotal = computed(() =>
    Math.max(0, this.selectedTotal() - this.selectedPixDiscount()),
  );

  readonly allItemsSelected = computed(
    () =>
      this.cartItems().length > 0 && this.selectedCartItems().length === this.cartItems().length,
  );

  isProductSelected(productId: string): boolean {
    return this.selectedCartItems().some((item) => item.product.id === productId);
  }

  setProductSelected(productId: string, selected: boolean): void {
    const ids = new Set(this.selectedCartItems().map((item) => item.product.id));

    if (selected) {
      ids.add(productId);
    } else {
      ids.delete(productId);
    }

    this.selectedProductIds.set([...ids]);
  }

  setProductsSelected(productIds: string[], selected: boolean): void {
    const ids = new Set(this.selectedCartItems().map((item) => item.product.id));

    for (const productId of productIds) {
      if (selected) {
        ids.add(productId);
      } else {
        ids.delete(productId);
      }
    }

    this.selectedProductIds.set([...ids]);
  }

  selectAllItems(selected: boolean): void {
    this.selectedProductIds.set(selected ? null : []);
  }

  private getStorageKey(): string | null {
    const userId = this.auth.currentUserId();
    if (!userId) {
      return this.guestCartKey;
    }
    return `${this.keyStorage}-${userId}`;
  }

  getStorageCart(key = this.getStorageKey()) {
    if (!this.isBrowser()) {
      return [];
    }

    if (!key) {
      return [];
    }
    const cartItems = sessionStorage.getItem(key);
    if (!cartItems) {
      return [];
    }
    try {
      const parsedCartItems = JSON.parse(cartItems) as CartItemModel[];

      return parsedCartItems.map((item) => ({
        ...item,
        product: {
          ...item.product,
          images: item.product.images.map((image) => {
            let img = image.replace(/\.(png|jpe?g|gif|bmp|tiff?|avif)(?=([?#]|$))/i, '.webp');
            if (!img.startsWith('http')) {
              img = img.replace(/^\/+/, '');
            }
            return img;
          }),
        },
      }));
    } catch {
      return [];
    }
  }

  private migrateGuestCart(userId: string): void {
    if (!this.isBrowser()) {
      return;
    }

    const guestCart = sessionStorage.getItem(this.guestCartKey);

    if (!guestCart) {
      return;
    }

    const userCartKey = `${this.keyStorage}-${userId}`;
    const existingUserCart = sessionStorage.getItem(userCartKey);

    try {
      const guestItems = JSON.parse(guestCart) as CartItemModel[];

      const userItems = existingUserCart ? (JSON.parse(existingUserCart) as CartItemModel[]) : [];

      const mergedItems = [...userItems];

      for (const guestItem of guestItems) {
        const existingItem = mergedItems.find((item) => item.product.id === guestItem.product.id);

        if (existingItem) {
          existingItem.quantity += guestItem.quantity;
        } else {
          mergedItems.push(guestItem);
        }
      }

      sessionStorage.setItem(userCartKey, JSON.stringify(mergedItems));

      sessionStorage.removeItem(this.guestCartKey);
    } catch (error) {
      console.error('Erro ao migrar carrinho:', error);
    }
  }

  validateAndApplyCoupon(couponCode: string): Observable<CouponValidationResult> {
    this.couponValidationError.set(null);

    return this.auth.ensureSession().pipe(
      switchMap((authenticated) => {
        if (!authenticated || !this.token.getAccessToken()) {
          return throwError(() => new Error('Entre na sua conta para validar um cupom.'));
        }

        return this.validateCouponAgainstCurrentCart(couponCode);

      }),
    );
  }

  // Mantém compatibilidade com consumidores existentes, incluindo o Tourino.
  // A aplicação efetiva continua sendo confirmada exclusivamente pela API.
  applyCoupon(couponCode: string): void {
    this.validateAndApplyCoupon(couponCode).subscribe({
      error: (error: unknown) => this.couponValidationError.set(error),
    });
  }

  private synchronizeCurrentCart(): Observable<CartItemModel[]> {
    if (this.loading) {
      const ready = this.loadReady;
      if (!ready) {
        return throwError(() => new Error('O carregamento inicial do carrinho ainda não foi iniciado.'));
      }
      return ready.pipe(
        switchMap(() => this.synchronizeCurrentCart()),
      );
    }

    if (this.initialLoadFailed) {
      return throwError(
        () => new Error('Não foi possível carregar seu carrinho. Tente novamente antes de validar o cupom.'),
      );
    }

    const items = this.cartItems();
    const queue = this.writes;
    const save = queue
      ? new Observable<CartItemModel[]>((subscriber) => {
          queue.next({ items, response: subscriber });
        })
      : this.injector.get(CartApi).save(items).pipe(
          tap((saved) => {
            if (this.cartItems() === items) this.acceptServerCart(saved);
          }),
        );

    return save.pipe(
      switchMap((saved) =>
        this.cartItems() === saved ? of(saved) : this.synchronizeCurrentCart(),
      ),
    );
  }

  private validateCouponAgainstCurrentCart(
    couponCode: string,
  ): Observable<CouponValidationResult> {
    return this.synchronizeCurrentCart().pipe(
      switchMap((syncedItems) =>
        this.couponCatalog.validate(couponCode).pipe(
          switchMap((result) =>
            this.cartItems() === syncedItems
              ? of(result)
              : this.validateCouponAgainstCurrentCart(couponCode),
          ),
        ),
      ),
      tap((result) => {
        const normalizedCode = couponCode.trim().toUpperCase();
        const isDailyCode = /-\d{8}$/.test(normalizedCode);

        this.appliedCoupon.set({
          code: isDailyCode ? normalizedCode : result.code,
          discountPercentage: result.discountPercent,
          ...(isDailyCode
            ? { campaignCode: result.code, validOn: this.couponCatalog.day() }
            : {}),
        });
        this.couponValidationError.set(null);
      }),
    );
  }

  refreshCouponValidity(): void {
    this.couponCatalog.refresh();
  }

  subtotal = computed(() => {
    return this.cartItems().reduce((total, item) => {
      return total + item.product.price * item.quantity;
    }, 0);
  });

  removeCoupon(): void {
    this.appliedCoupon.set(null);
    this.couponValidationError.set(null);
  }
  addCartItem(product: ProductModel, quantity: number = 1): void {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return;
    quantity = Math.min(quantity, 99);
    this.cartItems.update((items) => {
      const productFind = items.find((p) => p.product.id === product.id);

      if (productFind) {
        return items.map((item) => {
          if (item.product.id === product.id) {
            return { ...item, quantity: Math.min(99, item.quantity + quantity) };
          }
          return item;
        });
      } else {
        return [...items, { product: product, quantity: quantity }];
      }
    });

    const selection = this.selectedProductIds();
    if (selection !== null && !selection.includes(product.id)) {
      this.selectedProductIds.set([...selection, product.id]);
    }
  }

  setItemQuantity(productId: string, quantity: number): boolean {
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) return false;
    if (!this.cartItems().some((item) => item.product.id === productId)) return false;

    this.cartItems.update((items) =>
      items.map((item) => (item.product.id === productId ? { ...item, quantity } : item)),
    );
    return true;
  }

  decreaseQuantity(product: ProductModel): void {
    this.cartItems.update((items) => {
      const productFind = items.find((p) => p.product.id === product.id);

      if (!productFind) {
        return items;
      }

      return items.map((item) => {
        if (product.id === item.product.id) {
          return { ...item, quantity: Math.max(1, item.quantity - 1) };
        }
        return item;
      });
    });
  }

  removeCartItem(product: ProductModel): void {
    this.cartItems.update((items) => {
      return items.filter((item) => item.product.id !== product.id);
    });
  }

  cleanCartItem(): void {
    this.cartItems.set([]);
    this.selectedProductIds.set(null);
  }

  removeSelectedItems(): void {
    const selectedIds = new Set(this.selectedCartItems().map((item) => item.product.id));
    this.cartItems.update((items) => items.filter((item) => !selectedIds.has(item.product.id)));
    this.selectedProductIds.set(null);
  }

  total = computed(() => {
    let valorTotal = this.cartItems().reduce((total, item) => {
      return total + item.product.price * item.quantity;
    }, 0);

    const coupon = this.coupon();

    if (coupon) {
      valorTotal = valorTotal - (valorTotal * coupon!.discountPercentage) / 100;
    }
    return valorTotal;
  });

  discountValue = computed(() => {
    const discount = this.subtotal() - this.total();
    return discount > 0 ? discount : 0;
  });

  totalCartItens = computed(() => {
    return this.cartItems().reduce((total, item) => {
      return total + item.quantity;
    }, 0);
  });

  isEmpty = computed(() => {
    return this.cartItems().length === 0;
  });

  constructor() {
    effect((onCleanup) => {
      const userId = this.auth.currentUserId();
      if (!this.isBrowser()) return;

      this.initialLoadFailed = false;
      this.selectedProductIds.set(null);
      this.appliedCoupon.set(null);
      this.syncFailed.set(false);
      if (!userId || !this.token.getAccessToken()) {
        if (userId) this.migrateGuestCart(userId);
        this.cartItems.set(this.getStorageCart());
        return;
      }

      const api = this.injector.get(CartApi);
      const guest = this.getStorageCart(this.guestCartKey);
      this.cartItems.set([]);
      const loadReady = (this.loadReady = new ReplaySubject<void>(1));
      this.loading = true;
      const writes = (this.writes = new Subject<CartWrite>());
      const saving = writes
        .pipe(
          concatMap(({ items, response }) =>
            api.save(items).pipe(
              catchError((error: unknown) => {
                this.syncFailed.set(true);
                response?.error(error);
                return EMPTY;
              }),
              // Ignore responses superseded by a more recent edit.
              map((saved) => ({ items, saved, response })),
            ),
          ),
        )
        .subscribe(({ items, saved, response }) => {
          if (this.cartItems() === items) this.acceptServerCart(saved);
          response?.next(saved);
          response?.complete();
        });

      let mergeFailed = false;
      const loading = api
        .load(guest)
        .pipe(
          catchError((error) => {
            if (!guest.length) throw error;
            // An unavailable guest product must not block access to the account cart.
            mergeFailed = true;
            return api.load([]);
          }),
        )
        .subscribe({
          next: (items) => {
            if (guest.length && !mergeFailed) sessionStorage.removeItem(this.guestCartKey);
            const addedWhileLoading = untracked(this.cartItems);
            this.loading = false;
            this.acceptServerCart(items);
            this.syncFailed.set(mergeFailed);
            for (const item of addedWhileLoading) this.addCartItem(item.product, item.quantity);
            loadReady.next();
            loadReady.complete();
          },
          // Never replace a remote cart if its initial state is unknown.
          error: (error: unknown) => {
            this.loading = false;
            this.initialLoadFailed = true;
            this.syncFailed.set(true);
            loadReady.error(error);
          },
        });
      onCleanup(() => {
        loading.unsubscribe();
        saving.unsubscribe();
        loadReady.error(new Error('O carregamento do carrinho foi cancelado pela alteração da sessão.'));
        if (this.loadReady === loadReady) this.loadReady = undefined;
        this.writes = undefined;
        this.received = undefined;
        this.loading = false;
      });
    });

    effect(() => {
      const items = this.cartItems();
      const key = this.getStorageKey();
      if (!this.isBrowser() || !key || this.loading || this.initialLoadFailed) return;

      if (this.writes) {
        if (items !== this.received) this.writes.next({ items });
      } else {
        sessionStorage.setItem(key, JSON.stringify(items));
      }
    });
  }

  private acceptServerCart(items: CartItemModel[]) {
    this.received = items;
    this.cartItems.set(items);
    this.syncFailed.set(false);
  }

  private isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }
}
