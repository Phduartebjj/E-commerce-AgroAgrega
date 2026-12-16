import { isPlatformBrowser } from '@angular/common';
import { Component, computed, DestroyRef, inject, PLATFORM_ID, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Cart } from '../../core/services/cart/cart.service';
import { getCouponValidationMessage } from '../../core/services/coupon/coupon.service';
import { CartItemModel } from '../../models/cartItem';
import { ProductModel } from '../../models/product';
import { PrecoFormatadoPipe } from '../../shared/pipes/preco-formatado-pipe';
import { RouterLink } from '@angular/router';
import { CATALOG_ERROR, ProductService } from '../../core/services/product/product.service';
import type { ProductCatalogQuery } from '../../core/services/product/product.service';
import { ProductCardComponent } from '../products/product-card/product-card';
import { ProductComparisonComponent } from '../products/product-comparison/product-comparison';
import { getPartnerStoreLogo } from '../../shared/constants/partner-stores';

interface CartGroup {
  seller: string;
  items: CartItemModel[];
}

@Component({
  selector: 'app-cart',
  imports: [RouterLink, PrecoFormatadoPipe, ProductCardComponent, ProductComparisonComponent],
  templateUrl: './cart.html',
  styleUrl: './cart.css',
})
export class CartComponent {
  private readonly cart = inject(Cart);
  protected readonly productService = inject(ProductService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  readonly cartItems = this.cart.getCartItems();
  readonly syncFailed = this.cart.syncFailed;
  readonly totalItens = this.cart.totalCartItens;
  readonly isEmpty = this.cart.isEmpty;
  readonly coupon = this.cart.coupon;
  readonly couponExpired = this.cart.couponExpired;
  readonly selectedItemsCount = this.cart.selectedItemsCount;
  readonly selectedSubtotal = this.cart.selectedSubtotal;
  readonly selectedOriginalSubtotal = this.cart.selectedOriginalSubtotal;
  readonly selectedProductDiscount = this.cart.selectedProductDiscount;
  readonly selectedCouponDiscount = this.cart.selectedCouponDiscount;
  readonly selectedPixDiscount = this.cart.selectedPixDiscount;
  readonly selectedPixTotal = this.cart.selectedPixTotal;
  readonly allItemsSelected = this.cart.allItemsSelected;
  readonly shareFeedback = signal('');
  readonly couponFeedback = signal('');
  readonly couponApplying = signal(false);
  private readonly recommendationCatalog = signal<ProductModel[]>([]);
  readonly recommendationsLoading = signal(true);
  readonly recommendationsError = signal('');

  readonly cartGroups = computed<CartGroup[]>(() => {
    const groups = new Map<string, CartItemModel[]>();

    for (const item of this.cartItems()) {
      const seller =
        item.product.brand && item.product.brand !== 'none' ? item.product.brand : 'AgroAgrega';
      const sellerItems = groups.get(seller) ?? [];
      sellerItems.push(item);
      groups.set(seller, sellerItems);
    }

    return [...groups.entries()].map(([seller, items]) => ({ seller, items }));
  });

  readonly recommendations = computed(() => {
    const cartIds = new Set(this.cartItems().map((item) => item.product.id));
    return this.recommendationCatalog()
      .filter((product) => !cartIds.has(product.id))
      .slice(0, 5);
  });

  readonly comparedProductIds = signal<Set<string>>(new Set());
  private readonly comparedProductById = signal<Map<string, ProductModel>>(new Map());
  readonly comparisonOpen = signal(false);
  readonly comparisonAnnouncement = signal('');
  readonly comparedProducts = computed(() =>
    [...this.comparedProductIds()]
      .map((id) => this.comparedProductById().get(id))
      .filter((product): product is ProductModel => product !== undefined),
  );

  constructor() {
    if (!this.productService.hasApiClient) {
      this.recommendationsLoading.set(false);
      return;
    }

    this.productService.getCatalog(this.createRecommendationQuery()).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (response) => {
        this.recommendationCatalog.set(response.items);
        this.recommendationsError.set('');
        this.recommendationsLoading.set(false);
      },
      error: () => {
        this.recommendationCatalog.set([]);
        this.recommendationsError.set(CATALOG_ERROR);
        this.recommendationsLoading.set(false);
      },
    });
  }

  private createRecommendationQuery(): ProductCatalogQuery {
    return {
      category: 'Todos',
      search: '',
      brands: [],
      maxPrice: Infinity,
      minRating: 0,
      offers: false,
      offerTab: 'all',
      sort: 'mais_vendidos',
      page: 1,
      limit: 6,
    };
  }

  isProductCompared(productId: string): boolean {
    return this.comparedProductIds().has(productId);
  }

  toggleProductComparison(product: ProductModel): void {
    const currentIds = this.comparedProductIds();

    if (currentIds.has(product.id)) {
      this.removeComparedProduct(product.id);
      return;
    }

    if (currentIds.size >= 3) {
      this.comparisonAnnouncement.set('Você pode comparar até 3 produtos por vez.');
      return;
    }

    const nextProducts = new Map(this.comparedProductById());
    nextProducts.set(product.id, product);
    this.comparedProductById.set(nextProducts);
    this.comparedProductIds.set(new Set([...currentIds, product.id]));
    this.comparisonAnnouncement.set(
      `${product.title} foi adicionado à comparação. ${currentIds.size + 1} de 3 selecionados.`,
    );
  }

  removeComparedProduct(productId: string): void {
    const product = this.comparedProductById().get(productId);
    const nextProducts = new Map(this.comparedProductById());
    nextProducts.delete(productId);
    this.comparedProductById.set(nextProducts);
    const nextIds = new Set(this.comparedProductIds());
    nextIds.delete(productId);
    this.comparedProductIds.set(nextIds);

    if (nextIds.size < 2) {
      this.comparisonOpen.set(false);
    }

    this.comparisonAnnouncement.set(
      product ? `${product.title} foi removido da comparação.` : 'Produto removido da comparação.',
    );
  }

  clearComparison(): void {
    this.comparedProductIds.set(new Set());
    this.comparedProductById.set(new Map());
    this.comparisonOpen.set(false);
    this.comparisonAnnouncement.set('Seleção de comparação limpa.');
  }

  openComparison(): void {
    if (this.comparedProducts().length < 2) {
      this.comparisonAnnouncement.set('Selecione pelo menos 2 produtos para comparar.');
      return;
    }

    this.comparisonOpen.set(true);
  }

  closeComparison(): void {
    this.comparisonOpen.set(false);
  }

  addProduct(product: ProductModel): void {
    this.cart.addCartItem(product);
  }

  applyCoupon(couponCode: string): void {
    const normalizedCode = couponCode.trim().toUpperCase();

    if (!normalizedCode) {
      this.couponFeedback.set('Digite um código de cupom.');
      return;
    }

    if (this.couponApplying()) return;

    this.couponApplying.set(true);
    this.couponFeedback.set('Validando cupom...');

    this.cart.validateAndApplyCoupon(normalizedCode).subscribe({
      next: (result) => {
        this.couponFeedback.set(`Cupom ${result.code} aplicado com sucesso.`);
      },
      error: (error: unknown) => {
        this.couponFeedback.set(getCouponValidationMessage(error));
        this.couponApplying.set(false);
      },
      complete: () => this.couponApplying.set(false),
    });
  }

  removeCoupon(): void {
    this.cart.removeCoupon();
    this.couponFeedback.set('Cupom removido.');
  }

  removeProduct(product: ProductModel): void {
    this.cart.removeCartItem(product);
  }

  decreaseProductQuantity(product: ProductModel): void {
    this.cart.decreaseQuantity(product);
  }

  cleanInputValue(input: HTMLInputElement): void {
    input.value = '';
  }

  clearCart(): void {
    this.cart.cleanCartItem();
  }

  isProductSelected(productId: string): boolean {
    return this.cart.isProductSelected(productId);
  }

  toggleProduct(productId: string, selected: boolean): void {
    this.cart.setProductSelected(productId, selected);
  }

  toggleGroup(group: CartGroup, selected: boolean): void {
    this.cart.setProductsSelected(
      group.items.map((item) => item.product.id),
      selected,
    );
  }

  toggleAll(selected: boolean): void {
    this.cart.selectAllItems(selected);
  }

  isGroupSelected(group: CartGroup): boolean {
    return group.items.every((item) => this.isProductSelected(item.product.id));
  }

  isGroupPartiallySelected(group: CartGroup): boolean {
    const selectedCount = group.items.filter((item) =>
      this.isProductSelected(item.product.id),
    ).length;
    return selectedCount > 0 && selectedCount < group.items.length;
  }

  getDiscountPercent(product: ProductModel): number {
    if (!product.originalPrice || product.originalPrice <= product.price) {
      return 0;
    }

    return Math.round((1 - product.price / product.originalPrice) * 100);
  }

  partnerStoreLogo(seller: string): string {
    return getPartnerStoreLogo(seller);
  }

  preventEmptyCheckout(event: Event): void {
    if (this.selectedItemsCount() === 0) {
      event.preventDefault();
    }
  }

  async shareCart(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.cartItems().length === 0) {
      return;
    }

    const products = this.cartItems()
      .map((item) => `${item.quantity}x ${item.product.title}`)
      .join('\n');
    const url = `${window.location.origin}/cart`;
    const text = `Meu carrinho AgroAgrega:\n${products}`;

    try {
      if (navigator.share) {
        await navigator.share({ title: 'Meu carrinho AgroAgrega', text, url });
        this.showShareFeedback('Carrinho compartilhado.');
        return;
      }

      await navigator.clipboard.writeText(`${text}\n${url}`);
      this.showShareFeedback('Link do carrinho copiado.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      this.showShareFeedback('Não foi possível compartilhar agora.');
    }
  }

  private showShareFeedback(message: string): void {
    this.shareFeedback.set(message);
    window.setTimeout(() => this.shareFeedback.set(''), 3000);
  }
}
