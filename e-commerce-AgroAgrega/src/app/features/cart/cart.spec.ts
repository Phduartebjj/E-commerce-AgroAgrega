import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { apiProduct } from '@mocks/product-fixtures';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CartComponent } from './cart';
import { provideRouter, RouterLink } from '@angular/router';
import { PrecoFormatadoPipe } from '../../shared/pipes/preco-formatado-pipe';
import { Cart } from '../../core/services/cart/cart.service';
import { ProductModel } from '../../models/product';

// Verifica a renderização do carrinho, a seleção e o resumo reativo.
describe('CartComponent', () => {
  let component: CartComponent;
  let fixture: ComponentFixture<CartComponent>;
  let cart: Cart;

  const product: ProductModel = {
    id: 'cart-product',
    title: 'Sensor Agrícola',
    price: 100,
    originalPrice: 120,
    description: 'Sensor para monitoramento da lavoura',
    category: 'Ferramentas',
    weeklySales: 28,
    brand: 'AgroSense',
    rating: 4.8,
    images: ['assets/images/generated-products/product-001.webp'],
  };

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CartComponent, RouterLink, PrecoFormatadoPipe],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(CartComponent);
    component = fixture.componentInstance;
    cart = TestBed.inject(Cart);
    const http = TestBed.inject(HttpTestingController);
    const items = [apiProduct(1), apiProduct(2)];
    http.expectOne(req => req.url.endsWith('/products') && req.params.get('limit') === '100')
      .flush({ success: true, data: { items, total: items.length, page: 1, limit: 100 } });
    http.expectOne(req => req.url.endsWith('/products') && req.params.get('limit') === '6')
      .flush({ success: true, data: { items, total: items.length, page: 1, limit: 6 } });
    await fixture.whenStable();
  });

  it('recomenda produtos consultados na API e exclui os que já estão no carrinho', () => {
    cart.addCartItem({ ...product, id: apiProduct(1).id });

    expect(component.recommendations().map((item) => item.id)).toEqual([apiProduct(2).id]);
  });

  it('mostra erro nas recomendações sem apagar os itens do carrinho', () => {
    cart.addCartItem(product);
    fixture.destroy();

    fixture = TestBed.createComponent(CartComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    TestBed.inject(HttpTestingController)
      .expectOne(req => req.url.endsWith('/products') && req.params.get('limit') === '6')
      .error(new ProgressEvent('error'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Não foi possível carregar os produtos');
    expect(fixture.nativeElement.querySelector('.recommendations')).toBeNull();
    expect(cart.getCartItems()()).toHaveLength(1);
  });

  it('mantém os objetos selecionados na comparação sem consultar o catálogo global', () => {
    const first = { ...product, id: 'comparison-1' };
    const second = { ...product, id: 'comparison-2', title: 'Outro produto' };

    component.toggleProductComparison(first);
    component.toggleProductComparison(second);

    expect(component.comparedProducts()).toEqual([first, second]);

    component.removeComparedProduct(first.id);

    expect(component.comparedProducts()).toEqual([second]);
    expect(component.comparisonAnnouncement()).toContain(first.title);
  });

  it('should render cart selection, sharing and reactive summary actions', () => {
    cart.addCartItem(product);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.cart-toolbar')).toBeTruthy();
    expect(host.querySelector('.share-cart')?.textContent).toContain('Compartilhar carrinho');
    expect(host.querySelector('.cart-group__header')?.textContent).toContain('AgroSense');
    expect(host.querySelector<HTMLImageElement>('.partner-store-logo')?.getAttribute('src')).toBe(
      'assets/images/partner-stores/agrosense.png',
    );
    expect(host.querySelector('.checkout-button')?.textContent).toContain('Continuar (1)');

    component.toggleProduct(product.id, false);
    fixture.detectChanges();

    expect(component.selectedItemsCount()).toBe(0);
    expect(host.querySelector('.nothing-selected')).toBeTruthy();
    expect(host.querySelector('.checkout-button')?.classList).toContain(
      'checkout-button--disabled',
    );
  });

  it('deve encaminhar ações do carrinho para o serviço', () => {
    const product: ProductModel = {
      id: 'product-1',
      title: 'Produto',
      price: 10,
      description: 'Descrição',
      category: 'Ferramentas',
      weeklySales: 1,
      rating: 4,
      images: [],
    };
    const input = document.createElement('input');
    input.value = '2';

    component.addProduct(product);
    component.applyCoupon('BEMVINDO10');
    component.decreaseProductQuantity(product);
    component.removeProduct(product);
    component.cleanInputValue(input);
    component.clearCart();
    component.removeCoupon();

    expect(input.value).toBe('');
    expect(component.cartItems()).toEqual([]);
  });
});
