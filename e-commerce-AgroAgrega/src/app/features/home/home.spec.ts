import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiProduct } from '@mocks/product-fixtures';
import { Home } from './home';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let http: HttpTestingController;
  const request = () => http.expectOne(req => req.url.endsWith('/products'));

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

  it('preenche as duas vitrines e ordena os seis mais vendidos por vendas semanais', () => {
    const items = [3, 5, 7, 2, 6, 4, 1].map(apiProduct);
    expect(fixture.nativeElement.querySelector('.product-card')).toBeNull();
    request().flush({ success: true, data: { items, total: items.length, page: 1, limit: 100 } });
    fixture.detectChanges();
    const sections = fixture.nativeElement.querySelectorAll('app-product-carousel');
    expect(sections[0].querySelectorAll('h3')).toHaveLength(7);
    expect(sections[1].querySelectorAll('h3')).toHaveLength(6);
    expect(sections[1].querySelector('h3').textContent).toBe('Sensor 7');
    expect(fixture.componentInstance.maisVendidos().map(item => item.weeklySales)).toEqual([7, 6, 5, 4, 3, 2]);
  });

  it('mostra o erro de rede sem exibir produtos', () => {
    request().error(new ProgressEvent('error'));
    fixture.detectChanges();
    const host = fixture.nativeElement;
    expect(host.querySelector('[role="alert"]').textContent).toContain('Não foi possível carregar os produtos');
    expect(host.querySelector('.product-card')).toBeNull();
  });

  it('distingue catálogo vazio de falha de rede', () => {
    const host = fixture.nativeElement;
    request().flush({ success: true, data: { items: [], total: 0, page: 1, limit: 100 } });
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).toContain('Nenhum produto disponível');
  });
});
