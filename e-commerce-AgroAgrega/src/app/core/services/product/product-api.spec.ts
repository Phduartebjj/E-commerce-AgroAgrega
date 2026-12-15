import { HttpErrorResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { productsItems } from '../../data/products';
import { ProductModel } from '../../../models/product';
import type {
  CreateProductReviewResponse,
  ProductCatalogQuery,
  ProductCatalogResponse,
  ProductQuestionRecord,
  ProductQuestionsPage,
  ProductReviewsPage,
} from './product.service';
import { ProductService } from './product.service';

describe('ProductService API', () => {
  let service: ProductService;
  let httpTesting: HttpTestingController;

  const query: ProductCatalogQuery = {
    category: 'Insumos',
    search: ' milho ',
    brands: ['AgroSense', 'Biomatrix'],
    maxPrice: 500,
    minRating: 4,
    offers: true,
    minDiscount: 20,
    offerTab: 'ending',
    sort: 'menor_preco',
    page: 2,
    limit: 12,
  };

  const apiProduct = {
    id: '665f00000000000000000001',
    title: 'Sensor de umidade',
    description: 'Sensor para lavouras.',
    priceCents: 15090,
    originalPriceCents: 18990,
    category: 'Agricultura de Precisão' as const,
    brand: 'AgroSense',
    images: ['sensor.webp'],
    stock: 10,
    rating: 4.8,
    reviewCount: 5,
    weeklySales: 20,
    flashOffer: { discountPercent: 20, endsAt: '2026-12-31T23:59:59.000Z' },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    vi.restoreAllMocks();
  });

  it('envia apenas filtros aceitos e converte resposta paginada e preços da API', () => {
    let result: ProductCatalogResponse | undefined;
    service.getCatalog(query).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/products` &&
        candidate.params.get('category') === 'Insumos' &&
        candidate.params.get('search') === 'milho' &&
        candidate.params.getAll('brand')?.join(',') === 'AgroSense,Biomatrix' &&
        candidate.params.get('maxPriceCents') === '50000' &&
        candidate.params.get('sort') === 'price-asc' &&
        candidate.params.get('page') === '2' &&
        candidate.params.get('limit') === '12' &&
        !candidate.params.has('minRating') &&
        !candidate.params.has('offers') &&
        !candidate.params.has('minDiscount') &&
        !candidate.params.has('offerTab'),
    );
    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: { items: [apiProduct], total: 52, page: 2, limit: 12 },
    });

    expect(result).toEqual({
      items: [{
        id: apiProduct.id,
        title: apiProduct.title,
        description: apiProduct.description,
        price: 150.9,
        originalPrice: 189.9,
        category: apiProduct.category,
        brand: apiProduct.brand,
        images: apiProduct.images,
        stock: apiProduct.stock,
        rating: apiProduct.rating,
        reviewCount: apiProduct.reviewCount,
        weeklySales: apiProduct.weeklySales,
        flashOffer: true,
        flashOfferDiscount: 20,
        flashOfferDate: '2026-12-31',
      }],
      pagination: { page: 2, limit: 12, total: 52, totalPages: 5 },
      localFallback: false,
    });
  });

  it('omite categoria, busca e marcas vazias', () => {
    service.getCatalog({
      ...query,
      category: 'Todos',
      search: '  ',
      brands: ['', '  '],
    }).subscribe();

    const request = httpTesting.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/products` &&
        !candidate.params.has('category') &&
        !candidate.params.has('search') &&
        !candidate.params.has('brand'),
    );
    request.flush({ success: true, data: { items: [], total: 0, page: 1, limit: 12 } });
  });

  it('desembrulha e mapeia o detalhe do produto', () => {
    let result: ProductModel | undefined;
    service.getProductDetails(apiProduct.id).subscribe((product) => (result = product));

    const request = httpTesting.expectOne(
      `${environment.apiUrl}/products/${encodeURIComponent(apiProduct.id)}`,
    );
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, data: apiProduct });

    expect(result?.id).toBe(apiProduct.id);
    expect(result?.price).toBe(150.9);
    expect(result?.originalPrice).toBe(189.9);
    expect(result?.flashOffer).toBe(true);
    expect(result?.flashOfferDiscount).toBe(20);
    expect(result?.flashOfferDate).toBe('2026-12-31');
  });

  it('lista avaliações paginadas do produto', () => {
    let result: ProductReviewsPage | undefined;
    service.getProductReviews(apiProduct.id, 2, 5).subscribe((page) => (result = page));

    const request = httpTesting.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/products/${apiProduct.id}/reviews` &&
        candidate.params.get('page') === '2' &&
        candidate.params.get('limit') === '5',
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      data: {
        items: [{
          id: '665f00000000000000000002',
          authorName: 'Maria Silva',
          stars: 5,
          text: 'Atendeu muito bem ao que eu precisava.',
          createdAt: '2026-12-01T10:00:00.000Z',
        }],
        total: 11,
        page: 2,
        limit: 5,
        ratingDistribution: [{ stars: 5, count: 11 }],
      },
    });

    expect(result!.total).toBe(11);
    expect(result!.items[0].authorName).toBe('Maria Silva');
  });

  it('envia avaliação autenticada e recebe a nota e quantidade recalculadas', () => {
    let result: CreateProductReviewResponse | undefined;
    service.createProductReview(apiProduct.id, {
      stars: 4,
      text: 'Bom produto para a rotina da fazenda.',
    }).subscribe((response) => (result = response));

    const request = httpTesting.expectOne(
      `${environment.apiUrl}/products/${apiProduct.id}/reviews`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      stars: 4,
      text: 'Bom produto para a rotina da fazenda.',
    });
    request.flush({
      success: true,
      data: {
        review: {
          id: '665f00000000000000000002',
          authorName: 'Maria Silva',
          stars: 4,
          text: 'Bom produto para a rotina da fazenda.',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
        product: { rating: 4.5, reviewCount: 2 },
      },
    });

    expect(result!.product).toEqual({ rating: 4.5, reviewCount: 2 });
  });

  it('cria perguntas e lista suas respostas por produto', () => {
    let result: ProductQuestionRecord | ProductQuestionsPage | undefined;
    service.createProductQuestion(apiProduct.id, {
      text: 'Esse sensor funciona com energia solar?',
    }).subscribe((question) => (result = question));

    const createRequest = httpTesting.expectOne(
      `${environment.apiUrl}/products/${apiProduct.id}/questions`,
    );
    expect(createRequest.request.method).toBe('POST');
    createRequest.flush({
      success: true,
      data: {
        id: '665f00000000000000000003',
        authorName: 'João Souza',
        text: 'Esse sensor funciona com energia solar?',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    });
    expect(result).toEqual(expect.objectContaining({ authorName: 'João Souza' }));

    service.getProductQuestions(apiProduct.id, 1, 10).subscribe((page) => (result = page));
    const listRequest = httpTesting.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/products/${apiProduct.id}/questions` &&
        candidate.params.get('page') === '1' &&
        candidate.params.get('limit') === '10',
    );
    expect(listRequest.request.method).toBe('GET');
    listRequest.flush({
      success: true,
      data: {
        items: [{
          id: '665f00000000000000000003',
          authorName: 'João Souza',
          text: 'Esse sensor funciona com energia solar?',
          answer: { text: 'Sim, funciona.', answeredAt: '2026-12-02T10:00:00.000Z' },
          createdAt: '2026-12-01T10:00:00.000Z',
        }],
        total: 1,
        page: 1,
        limit: 10,
      },
    });
    expect(result).toEqual(expect.objectContaining({
      items: [expect.objectContaining({ answer: { text: 'Sim, funciona.', answeredAt: '2026-12-02T10:00:00.000Z' } })],
    }));
  });

  it('usa o catálogo local somente quando a API retorna erro de rede ou 5xx', () => {
    let response: ProductCatalogResponse | undefined;
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    service.getCatalog({
      ...query,
      category: 'Todos',
      search: '',
      brands: [],
      maxPrice: 10_000,
      minRating: 0,
      offers: false,
      offerTab: 'all',
    }).subscribe((result) => (response = result));

    const request = httpTesting.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/products` &&
        candidate.params.get('page') === '2',
    );
    request.flush({}, { status: 503, statusText: 'Service Unavailable' });

    expect(response?.localFallback).toBe(true);
    expect(response?.pagination.total).toBeGreaterThan(0);
  });

  it('não substitui erros 4xx da API por produtos locais', () => {
    let status: number | undefined;
    service.getProductDetails('produto-inexistente').subscribe({
      error: (error: HttpErrorResponse) => (status = error.status),
    });

    const request = httpTesting.expectOne(
      `${environment.apiUrl}/products/produto-inexistente`,
    );
    request.flush(
      { success: false, error: { code: 'NOT_FOUND', message: 'Produto não encontrado.' } },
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
