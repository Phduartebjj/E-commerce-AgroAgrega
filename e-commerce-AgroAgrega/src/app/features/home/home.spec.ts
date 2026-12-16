import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiProduct } from '@mocks/product-fixtures';
import { Home } from './home';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let http: HttpTestingController;

  const request = (limit: number) =>
    http.expectOne(
      (req) =>
        req.url.endsWith('/products') &&
        req.method === 'GET' &&
        req.params.get('limit') === String(limit),
    );

  const response = (items: ReturnType<typeof apiProduct>[]) => ({
    success: true,
    data: { items, total: items.length, page: 1, limit: items.length || 1 },
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('consulta destaques e mais vendidos separadamente na API', () => {
    const featuredRequest = request(8);
    const bestSellingRequest = request(6);
    const fullCatalogRequest = request(100);

    expect(featuredRequest.request.params.get('sort')).toBe('relevant');
    expect(featuredRequest.request.params.get('page')).toBe('1');
    expect(bestSellingRequest.request.params.get('sort')).toBe('relevant');
    expect(bestSellingRequest.request.params.get('page')).toBe('1');

    const featured = Array.from({ length: 8 }, (_, index) => apiProduct(index + 1));
    const bestSelling = [7, 6, 5, 4, 3, 2].map(apiProduct);

    fullCatalogRequest.flush(response([...featured, ...bestSelling]));
    featuredRequest.flush(response(featured));
    bestSellingRequest.flush(response(bestSelling));
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('app-product-carousel');
    expect(sections).toHaveLength(2);
    expect(sections[0].querySelectorAll('h3')).toHaveLength(8);
    expect(sections[1].querySelectorAll('h3')).toHaveLength(6);
    expect(fixture.componentInstance.produtosDestaque().map((item) => item.id))
      .toEqual(featured.map((item) => item.id));
    expect(fixture.componentInstance.maisVendidos().map((item) => item.weeklySales))
      .toEqual([7, 6, 5, 4, 3, 2]);
  });

  it('mostra erro de rede sem exibir produtos', () => {
    const featuredRequest = request(8);
    const bestSellingRequest = request(6);
    request(100).flush(response([]));
    bestSellingRequest.flush(response([apiProduct(1)]));
    featuredRequest.error(new ProgressEvent('error'));

    fixture.detectChanges();
    const host = fixture.nativeElement;
    expect(host.querySelector('[role="alert"]').textContent)
      .toContain('Não foi possível carregar os produtos');
    expect(host.querySelector('.product-card')).toBeNull();
    expect(host.querySelector('app-product-carousel')).toBeNull();
  });

  it('distingue catálogo vazio de falha de rede', () => {
    request(8).flush(response([]));
    request(6).flush(response([]));
    request(100).flush(response([]));

    fixture.detectChanges();
    const host = fixture.nativeElement;
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).toContain('Nenhum produto disponível');
    expect(host.querySelector('app-product-carousel')).toBeNull();
  });
});
