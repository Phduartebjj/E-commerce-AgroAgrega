import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { productsItems } from '../../data/products';
import { ProductModel } from '../../../models/product';
import type {
  ProductCatalogQuery,
  ProductCatalogResponse,
} from './product.service';
import { ProductService } from './product.service';

describe('ProductService API', () => {
  let service: ProductService;
  let httpTesting: HttpTestingController;

  const query: ProductCatalogQuery = {
    category: 'Insumos',
    search: 'milho',
    brands: ['AgroSense', 'Biomatrix'],
    maxPrice: 500,
    minRating: 4,
    offers: true,
    minDiscount: 20,
    offerTab: 'ending',
    sort: 'melhor_avaliados',
    page: 2,
    limit: 12,
    offset: 13,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('envia todos os filtros, ordenação e paginação à API', () => {
    let result: ProductCatalogResponse | undefined;
    service.getCatalog(query).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/products` &&
        candidate.params.get('category') === 'Insumos' &&
        candidate.params.get('search') === 'milho' &&
        candidate.params.getAll('brand')?.join(',') === 'AgroSense,Biomatrix' &&
        candidate.params.get('maxPrice') === '500' &&
        candidate.params.get('minRating') === '4' &&
        candidate.params.get('offers') === 'true' &&
        candidate.params.get('minDiscount') === '20' &&
        candidate.params.get('offerTab') === 'ending' &&
        candidate.params.get('sort') === 'melhor_avaliados' &&
        candidate.params.get('page') === '2' &&
        candidate.params.get('limit') === '12' &&
        candidate.params.get('offset') === '13',
    );
    expect(request.request.method).toBe('GET');

    const response: ProductCatalogResponse = {
      items: [],
      pagination: { page: 2, limit: 12, total: 0, totalPages: 1 },
      facets: { brands: [], maxPrice: 0, categoryCounts: {} },
    };
    request.flush(response);

    expect(result).toEqual({ ...response, localFallback: false });
  });

  it('carrega o detalhe do produto pela API', () => {
    let result: ProductModel | undefined;
    service.getProductDetails(productsItems[0].id).subscribe((product) => (result = product));

    const request = httpTesting.expectOne(
      `${environment.apiUrl}/products/${encodeURIComponent(productsItems[0].id)}`,
    );
    expect(request.request.method).toBe('GET');
    request.flush(productsItems[0]);

    expect(result).toEqual(productsItems[0]);
  });

  it('preserva o 404 da API para IDs de produto inexistentes', () => {
    let status: number | undefined;
    service.getProductDetails('produto-inexistente').subscribe({
      error: (error: { status?: number }) => (status = error.status),
    });

    const request = httpTesting.expectOne(
      `${environment.apiUrl}/products/produto-inexistente`,
    );
    request.flush(
      { error: { code: 'PRODUCT_NOT_FOUND', message: 'Produto não encontrado.' } },
      { status: 404, statusText: 'Not Found' },
    );

    expect(status).toBe(404);
  });

  it('usa o catálogo local durante o SSR sem requisitar a API', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    service = TestBed.inject(ProductService);
    httpTesting = TestBed.inject(HttpTestingController);

    let response: ProductCatalogResponse | undefined;
    service.getCatalog({
      category: 'Todos',
      search: '',
      brands: [],
      maxPrice: 10_000,
      minRating: 0,
      offers: false,
      offerTab: 'all',
      sort: 'mais_vendidos',
      page: 1,
      limit: 12,
    }).subscribe((result) => (response = result));

    expect(response?.pagination.total).toBe(52);
    expect(response?.items).toHaveLength(12);
    httpTesting.expectNone(`${environment.apiUrl}/products`);

    let product: ProductModel | undefined;
    service.getProductDetails(productsItems[0].id).subscribe((result) => (product = result));
    expect(product?.id).toBe(productsItems[0].id);
    httpTesting.expectNone(`${environment.apiUrl}/products/${productsItems[0].id}`);
  });
});
