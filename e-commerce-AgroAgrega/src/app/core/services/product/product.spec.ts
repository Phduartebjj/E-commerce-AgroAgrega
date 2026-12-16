import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiProduct } from '@mocks/product-fixtures';
import { environment } from '../../../../environments/environment';
import { mapApiProduct, ProductService, selectDailyPopularProducts } from './product.service';

describe('ProductService', () => {
  let service: ProductService;
  let http: HttpTestingController;

  function expectPage(page: number) {
    return http.expectOne(req => req.method === 'GET' && req.url === `${environment.apiUrl}/products` &&
      req.params.get('page') === String(page) && req.params.get('limit') === '100');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ProductService);
  });

  afterEach(() => http.verify());

  it('publica todas as páginas juntas e mantém preços e ofertas da API', () => {
    const products = service.getProducts();
    expect(products()).toEqual([]);
    expect(service.catalogLoading()).toBe(true);
    const items = Array.from({ length: 100 }, (_, index) => apiProduct(index));
    expectPage(1).flush({ success: true, data: { items, total: 101, page: 1, limit: 100 } });
    expect(products()).toEqual([]);

    const offer = {
      ...apiProduct(100), priceCents: 8000, originalPriceCents: 10000,
      flashOffer: { discountPercent: 20, endsAt: '2030-12-31T12:00:00Z' },
    };
    expectPage(2).flush({ success: true, data: { items: [offer], total: 101, page: 2, limit: 100 } });

    expect(service.catalogLoading()).toBe(false);
    expect(products()).toHaveLength(101);
    expect(products().filter(p => p.flashOffer)).toEqual([expect.objectContaining({
      id: offer.id, price: 80, originalPrice: 100, flashOfferDiscount: 20, flashOfferDate: '2030-12-31',
    })]);
    expect(service.getProductById(items[0].id)?.price).toBe(750);
  });

  it('limpa dados anteriores quando uma atualização falha', () => {
    const item = apiProduct(1);
    expectPage(1).flush({ success: true, data: { items: [item], total: 1, page: 1, limit: 100 } });
    expect(service.getProducts()()).toHaveLength(1);
    service.loadProducts();
    expectPage(1).flush({}, { status: 503, statusText: 'Service Unavailable' });
    expect(service.getProducts()()).toEqual([]);
    expect(service.catalogError()).toContain('Não foi possível carregar os produtos');
    expect(service.catalogLoading()).toBe(false);
  });

  it('atualiza o produto com o resumo de avaliações recebido da API', () => {
    const item = apiProduct(1);
    expectPage(1).flush({ success: true, data: { items: [item], total: 1, page: 1, limit: 100 } });
    service.applyReviewSummary(item.id, {
      id: 'review', authorName: 'Cliente', stars: 5, text: 'Muito bom!', createdAt: '2026-01-01',
    }, 4.8, 2);
    expect(service.getProductById(item.id)).toMatchObject({
      rating: 4.8, reviewCount: 2, reviews: [{ text: 'Muito bom!', stars: 5 }],
    });
  });
});

describe('selectDailyPopularProducts', () => {
  it('deve renovar os mais procurados diariamente sem repetir os itens do dia anterior', () => {
    const products = Array.from({ length: 40 }, (_, i) => mapApiProduct(apiProduct(i)));
    const selections = Array.from({ length: 7 }, (_, day) =>
      selectDailyPopularProducts(products, new Date(2026, 8, 21 + day, 12), 8),
    );
    const topProducts = new Set(
      [...products]
        .sort((first, second) => (second.weeklySales ?? 0) - (first.weeklySales ?? 0))
        .slice(0, 31)
        .map((product) => product.id),
    );

    expect(selections.every((selection) => selection.length === 8)).toBe(true);
    expect(
      selections.every((selection) => selection.every((product) => topProducts.has(product.id))),
    ).toBe(true);
    expect(
      selectDailyPopularProducts(products, new Date(2026, 8, 21, 23), 8).map(
        (product) => product.id,
      ),
    ).toEqual(selections[0].map((product) => product.id));

    for (let day = 1; day < selections.length; day += 1) {
      const previousIds = new Set(selections[day - 1].map((product) => product.id));
      expect(selections[day].some((product) => previousIds.has(product.id))).toBe(false);
    }

    const todayHome = selectDailyPopularProducts(products, new Date(2026, 8, 21), 6);
    const tomorrowHome = selectDailyPopularProducts(products, new Date(2026, 8, 22), 6);
    const todayHomeIds = new Set(todayHome.map((product) => product.id));
    expect(todayHome).toHaveLength(6);
    expect(tomorrowHome.some((product) => todayHomeIds.has(product.id))).toBe(false);
  });
});
