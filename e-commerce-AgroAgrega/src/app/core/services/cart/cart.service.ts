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
import { CouponService, type ValidatedCoupon } from '../coupon/coupon.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, Subject, EMPTY, map, catchError, concatMap } from 'rxjs';
import { CartApi } from './cart-api.service';
import { Auth } from '../auth/auth.service';
@Injectable({
  providedIn: 'root',
})
export class Cart {
  private readonly guestCartKey = 'my-storage-cart-guest';
  private platformId = inject(PLATFORM_ID);
  private cartItems = signal<CartItemModel[]>([]);
  private selectedProductIds = signal<string[] | null>(null);
  private readonly couponCatalog = inject(CouponService);
  private readonly appliedCoupon = signal<ValidatedCoupon | null>(null);
  readonly coupon = computed(() => {
    const coupon = this.appliedCoupon();
    return coupon?.validOn && coupon.validOn !== this.couponCatalog.day() ? null : coupon;
  });
  readonly couponExpired = computed(() => Boolean(this.appliedCoupon() && !this.coupon()));
  private readonly auth = inject(Auth);
  private couponRequest?: Subscription;
  private pendingCoupon?: { code: string; done?: (error?: string) => void };
  readonly couponError = signal('');
  private readonly injector = inject(Injector);
  readonly syncFailed = signal(false);
  private writes?: Subject<CartItemModel[]>;
  private received?: CartItemModel[];
  private loading = false;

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
    if (!coupon) return 0;
    if (this.allItemsSelected()) return this.discountValue();
    // A partial checkout has a different subtotal. Orders revalidate this estimate.
    return (
      Math.round((Math.round(this.selectedSubtotal() * 100) * coupon.discountPercentage) / 100) /
      100
    );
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

  private guestItems(): CartItemModel[] {
    try {
      const items = JSON.parse(sessionStorage.getItem(this.guestCartKey) ?? '[]');
      return Array.isArray(items)
        ? items.filter(
            (item) => item?.product?.id && Number.isInteger(item.quantity) && item.quantity > 0,
          )
        : [];
    } catch {
      return [];
    }
  }

  applyCoupon(code: string, done?: (error?: string) => void): void {
    this.couponRequest?.unsubscribe();
    this.couponError.set('');
    this.pendingCoupon = { code, done };
    if (this.writes && this.cartItems() !== this.received) {
      if (this.syncFailed()) this.failCoupon('Sincronize o carrinho antes de aplicar o cupom.');
      return;
    }
    const items = this.cartItems();
    this.couponRequest = this.couponCatalog.validate(code).subscribe({
      next: (coupon) => {
        if (this.writes && items !== this.cartItems()) return;
        this.pendingCoupon = undefined;
        this.appliedCoupon.set(coupon);
        done?.();
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.error?.error?.code === 'COUPON_ALREADY_USED') {
          const current = this.appliedCoupon();
          if ((current?.campaignCode ?? current?.code) === 'AGRO20') this.appliedCoupon.set(null);
        }
        const message =
          error instanceof HttpErrorResponse
            ? error.status === 401
              ? 'Entre novamente para usar cupons.'
              : error.error?.error?.message
            : error instanceof Error
              ? error.message
              : null;
        this.failCoupon(message || 'Não foi possível validar o cupom.');
      },
    });
  }

  private failCoupon(message: string) {
    const pending = this.pendingCoupon;
    this.pendingCoupon = undefined;
    this.couponError.set(message);
    pending?.done?.(message);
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
    this.couponRequest?.unsubscribe();
    this.pendingCoupon = undefined;
    this.couponError.set('');
    this.appliedCoupon.set(null);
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

  discountValue = computed(() =>
    Math.min(this.subtotal(), (this.coupon()?.discountCents ?? 0) / 100),
  );
  total = computed(() => Math.max(0, this.subtotal() - this.discountValue()));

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

      this.selectedProductIds.set(null);
      this.removeCoupon();
      this.syncFailed.set(false);
      const guest = this.guestItems();
      if (!userId) {
        this.cartItems.set(guest);
        return;
      }

      const api = this.injector.get(CartApi);
      this.cartItems.set([]);
      this.loading = true;
      const writes = new Subject<CartItemModel[]>();
      this.writes = writes;
      const saving = writes
        .pipe(
          concatMap((items) =>
            api.save(items).pipe(
              catchError(() => {
                this.syncFailed.set(true);
                if (this.pendingCoupon) this.failCoupon('Não foi possível salvar o carrinho.');
                return EMPTY;
              }),
              // Ignore responses superseded by a more recent edit.
              map((saved) => ({ items, saved })),
            ),
          ),
        )
        .subscribe(({ items, saved }) => {
          if (this.cartItems() === items) this.acceptServerCart(saved);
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
          },
          // Never replace a remote cart if its initial state is unknown.
          error: () => {
            this.syncFailed.set(true);
            if (this.pendingCoupon) this.failCoupon('Não foi possível carregar o carrinho.');
          },
        });
      onCleanup(() => {
        this.couponRequest?.unsubscribe();
        loading.unsubscribe();
        saving.unsubscribe();
        this.writes = undefined;
        this.received = undefined;
        this.loading = false;
      });
    });

    effect(() => {
      const items = this.cartItems();
      const userId = this.auth.currentUserId();
      if (!this.isBrowser() || this.loading) return;

      if (this.writes) {
        if (items !== this.received) {
          this.couponRequest?.unsubscribe();
          const coupon = untracked(this.coupon);
          if (coupon && !this.pendingCoupon) this.pendingCoupon = { code: coupon.code };
          this.appliedCoupon.set(null);
          this.writes.next(items);
        }
      } else if (!userId) {
        sessionStorage.setItem(this.guestCartKey, JSON.stringify(items));
      }
    });
  }

  private acceptServerCart(items: CartItemModel[]) {
    this.received = items;
    this.cartItems.set(items);
    this.syncFailed.set(false);
    if (this.pendingCoupon) this.applyCoupon(this.pendingCoupon.code, this.pendingCoupon.done);
  }

  private isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }
}
