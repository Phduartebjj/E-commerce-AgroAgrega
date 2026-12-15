import {
  HttpClient,
  HttpErrorResponse,
  HttpParams,
} from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { Observable, catchError, map, of, throwError } from 'rxjs';
import { productsItems } from '../../data/products';
import { ProductCategory, ProductModel, ReviewModel } from '../../../models/product';
import type { BrandOption } from '../../../models/product';
import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';

export type CatalogSortOrder =
  | 'mais_vendidos'
  | 'melhor_avaliados'
  | 'menor_preco'
  | 'maior_preco';

export type OfferTab = 'all' | 'popular' | 'ending';

export interface ProductCatalogQuery {
  category: ProductCategory | 'Todos';
  search: string;
  brands: string[];
  maxPrice: number;
  minRating: number;
  offers: boolean;
  minDiscount?: number;
  offerTab: OfferTab;
  sort: CatalogSortOrder;
  page: number;
  limit: number;
}

export interface ProductCatalogResponse {
  items: ProductModel[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  facets?: {
    brands: string[];
    maxPrice: number;
    categoryCounts: Record<string, number>;
  };
  localFallback?: boolean;
}

export interface ProductReviewRecord {
  id: string;
  authorName: string;
  stars: number;
  text: string;
  createdAt: string;
}

export interface ProductQuestionRecord {
  id: string;
  authorName: string;
  text: string;
  answer?: { text: string; answeredAt: string };
  createdAt: string;
}

export interface ProductReviewsPage {
  items: ProductReviewRecord[];
  total: number;
  page: number;
  limit: number;
  ratingDistribution: { stars: number; count: number }[];
}

export interface ProductQuestionsPage {
  items: ProductQuestionRecord[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateProductReviewResponse {
  review: ProductReviewRecord;
  product: { rating: number; reviewCount: number };
}

export interface ProductApiRecord {
  id: string;
  title: string;
  description: string;
  priceCents: number;
  originalPriceCents?: number | null;
  category: ProductCategory;
  brand?: string;
  images: string[];
  stock?: number;
  rating: number;
  reviewCount?: number;
  weeklySales?: number;
  flashOffer?: { discountPercent: number; endsAt: string } | null;
  reviews?: ReviewModel[];
  originCep: string;
  active: boolean;
}

interface ProductApiList {
  items: ProductApiRecord[];
  total: number;
  page: number;
  limit: number;
}

export function mapApiProduct(product: ProductApiRecord): ProductModel {
  return {
    id: product.id,
    title: product.title,
    description: product.description,
    price: product.priceCents / 100,
    originalPrice: product.originalPriceCents == null
      ? undefined
      : product.originalPriceCents / 100,
    category: product.category,
    brand: product.brand,
    images: product.images,
    stock: product.stock,
    rating: product.rating,
    reviewCount: product.reviewCount,
    weeklySales: product.weeklySales,
    reviews: product.reviews,
    flashOffer: Boolean(product.flashOffer),
    flashOfferDiscount: product.flashOffer?.discountPercent,
    flashOfferDate: product.flashOffer?.endsAt.slice(0, 10),
  };
}

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly baseProducts = signal<ProductModel[]>(productsItems);
  private readonly catalogDate = signal(new Date());
  private readonly storageKey = 'agroagrega-catalog-v1';
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private readonly products = computed(() =>
    applyDailyFlashOffers(this.baseProducts(), this.catalogDate()),
  );

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const saved = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
        if (Array.isArray(saved) && saved.every((product) => typeof product.id === 'string' &&
          typeof product.title === 'string' && Number.isFinite(product.price) && Array.isArray(product.images))) {
          this.baseProducts.set(saved);
        }
      } catch { /* Keep the bundled catalog if local data is unavailable. */ }
      this.scheduleNextDailyRefresh();
      this.destroyRef.onDestroy(() => clearTimeout(this.refreshTimer));
    }
  }

  getProducts() {
    return this.products;
  }

  get hasApiClient(): boolean {
    return this.http !== null;
  }

  getCatalog(query: ProductCatalogQuery): Observable<ProductCatalogResponse> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return of(this.filterLocalCatalog(query));
    }

    let params = new HttpParams()
      .set('sort', this.toApiSort(query.sort))
      .set('page', String(query.page))
      .set('limit', String(query.limit));

    if (query.category !== 'Todos') {
      params = params.set('category', query.category);
    }

    const search = query.search.trim();
    if (search) {
      params = params.set('search', search);
    }

    if (Number.isFinite(query.maxPrice)) {
      params = params.set('maxPriceCents', String(Math.round(query.maxPrice * 100)));
    }

    for (const brand of query.brands) {
      if (brand.trim()) {
        params = params.append('brand', brand.trim());
      }
    }

    return this.http
      .get<ApiSuccessResponse<ProductApiList>>(`${environment.apiUrl}/products`, { params })
      .pipe(
        map((response) => {
          if (response?.success !== true || !response.data) {
            throw new Error('A API retornou uma lista de produtos inválida.');
          }

          const { data } = response;
          return {
            items: data.items.map(mapApiProduct),
            pagination: {
              page: data.page,
              limit: data.limit,
              total: data.total,
              totalPages: Math.max(1, Math.ceil(data.total / data.limit)),
            },
            localFallback: false,
          };
        }),
        catchError((error: unknown) => {
          if (!(error instanceof HttpErrorResponse) ||
              (error.status !== 0 && error.status < 500)) {
            return throwError(() => error);
          }

          console.warn('A API do catálogo está indisponível; usando os produtos locais.', error);
          return of(this.filterLocalCatalog(query));
        }),
      );
  }

  getProductDetails(id: string): Observable<ProductModel> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      const product = this.getProductById(id);
      return product
        ? of(product)
        : throwError(
            () =>
              new HttpErrorResponse({
                status: 404,
                statusText: 'Not Found',
                error: { error: { code: 'PRODUCT_NOT_FOUND', message: 'Produto não encontrado.' } },
              }),
          );
    }

    return this.http
      .get<ApiSuccessResponse<ProductApiRecord>>(
        `${environment.apiUrl}/products/${encodeURIComponent(id)}`,
      )
      .pipe(
        map((response) => {
          if (response?.success !== true || !response.data) {
            throw new Error('A API retornou um produto inválido.');
          }
          return mapApiProduct(response.data);
        }),
        catchError((error: unknown) => {
          if (!(error instanceof HttpErrorResponse) ||
              (error.status !== 0 && error.status < 500)) {
            return throwError(() => error);
          }

          const product = this.getProductById(id);
          if (product) {
            console.warn('A API do produto está indisponível; usando o produto local.', error);
            return of(product);
          }

          return throwError(() => error);
        }),
      );
  }

  getProductReviews(
    productId: string,
    page = 1,
    limit = 10,
  ): Observable<ProductReviewsPage> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return of({ items: [], total: 0, page, limit, ratingDistribution: [] });
    }

    return this.http
      .get<ApiSuccessResponse<ProductReviewsPage>>(
        `${environment.apiUrl}/products/${encodeURIComponent(productId)}/reviews`,
        { params: { page: String(page), limit: String(limit) } },
      )
      .pipe(map((response) => this.unwrapApiData(response, 'lista de avaliações')));
  }

  createProductReview(
    productId: string,
    review: { stars: number; text: string },
  ): Observable<CreateProductReviewResponse> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error('API de avaliações indisponível neste ambiente.'));
    }

    return this.http
      .post<ApiSuccessResponse<CreateProductReviewResponse>>(
        `${environment.apiUrl}/products/${encodeURIComponent(productId)}/reviews`,
        review,
      )
      .pipe(map((response) => this.unwrapApiData(response, 'avaliação')));
  }

  getProductQuestions(
    productId: string,
    page = 1,
    limit = 10,
  ): Observable<ProductQuestionsPage> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return of({ items: [], total: 0, page, limit });
    }

    return this.http
      .get<ApiSuccessResponse<ProductQuestionsPage>>(
        `${environment.apiUrl}/products/${encodeURIComponent(productId)}/questions`,
        { params: { page: String(page), limit: String(limit) } },
      )
      .pipe(map((response) => this.unwrapApiData(response, 'lista de perguntas')));
  }

  createProductQuestion(
    productId: string,
    question: { text: string },
  ): Observable<ProductQuestionRecord> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error('API de perguntas indisponível neste ambiente.'));
    }

    return this.http
      .post<ApiSuccessResponse<ProductQuestionRecord>>(
        `${environment.apiUrl}/products/${encodeURIComponent(productId)}/questions`,
        question,
      )
      .pipe(map((response) => this.unwrapApiData(response, 'pergunta')));
  }

  applyReviewSummary(
    productId: string,
    review: ProductReviewRecord,
    rating: number,
    reviewCount: number,
  ): void {
    this.baseProducts.update((products) =>
      products.map((product) =>
        product.id === productId
          ? {
              ...product,
              rating,
              reviewCount,
              reviews: [
                {
                  id: review.id,
                  author: review.authorName,
                  stars: review.stars,
                  text: review.text,
                  createdAt: review.createdAt,
                },
                ...(product.reviews ?? []),
              ],
            }
          : product,
      ),
    );
  }

  private unwrapApiData<T>(
    response: ApiSuccessResponse<T>,
    resource: string,
  ): T {
    if (response?.success !== true || response.data === undefined) {
      throw new Error(`A API retornou uma ${resource} inválida.`);
    }
    return response.data;
  }

  private toApiSort(sort: CatalogSortOrder): 'relevant' | 'price-asc' | 'price-desc' {
    if (sort === 'menor_preco') return 'price-asc';
    if (sort === 'maior_preco') return 'price-desc';
    return 'relevant';
  }

  getDailyPopularProducts(count: number) {
    return computed(() => selectDailyPopularProducts(this.products(), this.catalogDate(), count));
  }

  getProductById(id: string): ProductModel | undefined {
    return this.products().find((product) => product.id === id);
  }

  getBaseProductById(id: string): ProductModel | undefined {
    return this.baseProducts().find((product) => product.id === id);
  }

  /**
   * Lista produtos via API (GET /products). Somente admin.
   */
  getCatalogApi(): Observable<ProductModel[]> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return of(this.baseProducts());
    }

    return this.http
      .get<ApiSuccessResponse<{ items: ProductApiRecord[] }>>(
        `${environment.apiUrl}/products`,
        {
          params: {
            sort: 'relevant',
            page: '1',
            limit: '100',
          },
        },
      )
      .pipe(
        map((response) => {
          if (response?.success !== true || !response.data) {
            throw new Error('A API retornou uma resposta inválida.');
          }
          return response.data.items.map(mapApiProduct);
        }),
        catchError((error: unknown) => {
          console.warn('Não foi possível carregar produtos da API; usando dados locais.', error);
          return of(this.baseProducts());
        }),
      );
  }

  saveProduct(product: ProductModel): boolean {
    if (!product.title.trim() || !Number.isFinite(product.price) || product.price <= 0 ||
        !this.getProductCategories().includes(product.category)) return false;
    const entry = { ...product, title: product.title.trim(), price: Math.round(product.price * 100) / 100 };
    const exists = this.baseProducts().some((item) => item.id === entry.id);
    this.baseProducts.update((items) => exists ? items.map((item) => item.id === entry.id ? entry : item) : [...items, entry]);
    this.persistCatalog();
    return true;
  }

  deleteProduct(id: string): void {
    this.baseProducts.update((items) => items.filter((item) => item.id !== id));
    this.persistCatalog();
  }

  /**
   * Cria um produto via API (POST /products). Somente admin.
   */
  createProductApi(product: Omit<ProductModel, 'id'>): Observable<ProductModel> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error('HTTP client indisponível.'));
    }

    const payload: Omit<ProductApiRecord, 'id' | 'rating' | 'reviewCount'> = {
      title: product.title.trim(),
      description: product.description.trim(),
      priceCents: Math.round(product.price * 100),
      originalPriceCents: product.originalPrice
        ? Math.round(product.originalPrice * 100)
        : undefined,
      category: product.category,
      brand: product.brand,
      images: product.images,
      stock: 0,
      weeklySales: product.weeklySales ?? 0,
      originCep: '20211060',
      active: true,
    };

    return this.http
      .post<ApiSuccessResponse<ProductApiRecord>>(
        `${environment.apiUrl}/products`,
        payload,
      )
      .pipe(
        map((response: ApiSuccessResponse<ProductApiRecord>) => {
          if (response?.success !== true || !response.data) {
            throw new Error('A API retornou uma resposta inválida.');
          }
          return mapApiProduct(response.data);
        }),
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse) {
            const status = error.status;
            if (status === 400 || status === 403 || status === 404) {
              return throwError(() => error);
            }
          }
          return throwError(() => error);
        }),
      );
  }

  /**
   * Atualiza um produto via API (PATCH /products/:id). Somente admin.
   */
  updateProductApi(
    id: string,
    product: Partial<Omit<ProductModel, 'id'>>,
  ): Observable<ProductModel> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error('HTTP client indisponível.'));
    }

    const payload: Partial<ProductApiRecord> = {};
    if (product.title !== undefined) payload.title = product.title.trim();
    if (product.description !== undefined) {
      payload.description = product.description.trim();
    }
    if (product.price !== undefined) {
      payload.priceCents = Math.round(product.price * 100);
    }
    if (product.originalPrice !== undefined) {
      payload.originalPriceCents = Math.round(product.originalPrice * 100);
    }
    if (product.category !== undefined) payload.category = product.category;
    if (product.brand !== undefined) payload.brand = product.brand;
    if (product.images !== undefined) payload.images = product.images;
    if (product.weeklySales !== undefined) {
      payload.weeklySales = product.weeklySales;
    }

    return this.http
      .patch<ApiSuccessResponse<ProductApiRecord>>(
        `${environment.apiUrl}/products/${encodeURIComponent(id)}`,
        payload,
      )
      .pipe(
        map((response: ApiSuccessResponse<ProductApiRecord>) => {
          if (response?.success !== true || !response.data) {
            throw new Error('A API retornou uma resposta inválida.');
          }
          return mapApiProduct(response.data);
        }),
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse) {
            const status = error.status;
            if (status === 400 || status === 403 || status === 404) {
              return throwError(() => error);
            }
          }
          return throwError(() => error);
        }),
      );
  }

  /**
   * Exclui um produto via API (DELETE /products/:id). Somente admin.
   */
  deleteProductApi(id: string): Observable<{ id: string }> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error('HTTP client indisponível.'));
    }

    return this.http
      .delete<ApiSuccessResponse<{ id: string }>>(
        `${environment.apiUrl}/products/${encodeURIComponent(id)}`,
      )
      .pipe(
        map((response: ApiSuccessResponse<{ id: string }>) => {
          if (response?.success !== true || !response.data) {
            throw new Error('A API retornou uma resposta inválida.');
          }
          return response.data;
        }),
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse) {
            const status = error.status;
            if (status === 400 || status === 403 || status === 404) {
              return throwError(() => error);
            }
          }
          return throwError(() => error);
        }),
      );
  }

  private persistCatalog(): void {
    if (isPlatformBrowser(this.platformId)) localStorage.setItem(this.storageKey, JSON.stringify(this.baseProducts()));
  }

  private filterLocalCatalog(query: ProductCatalogQuery): ProductCatalogResponse {
    const normalize = (value: string) =>
      value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
    let filtered = [...this.products()];

    if (query.category !== 'Todos') {
      filtered = filtered.filter((product) => product.category === query.category);
    }
    if (query.search.trim()) {
      const search = normalize(query.search.trim());
      filtered = filtered.filter((product) =>
        normalize(`${product.title} ${product.category} ${product.description} ${product.brand ?? ''}`)
          .includes(search),
      );
    }
    if (query.brands.length) {
      filtered = filtered.filter((product) => query.brands.includes(product.brand ?? 'none'));
    }
    filtered = filtered.filter(
      (product) => product.price <= query.maxPrice && product.rating >= query.minRating,
    );
    if (query.offers || query.offerTab !== 'all') {
      filtered = filtered.filter((product) => product.flashOffer === true);
    }
    if (query.offerTab === 'ending') {
      const today = new Date();
      const todayKey = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, '0'),
        String(today.getDate()).padStart(2, '0'),
      ].join('-');
      filtered = filtered.filter((product) => product.flashOfferDate === todayKey);
    }
    if (query.minDiscount !== undefined) {
      const minimumDiscount = query.minDiscount;
      filtered = filtered.filter(
        (product) => (product.flashOfferDiscount ?? 0) >= minimumDiscount,
      );
    }

    filtered.sort((first, second) => {
      switch (query.sort) {
        case 'melhor_avaliados':
          return second.rating - first.rating || (second.weeklySales ?? 0) - (first.weeklySales ?? 0);
        case 'menor_preco':
          return first.price - second.price;
        case 'maior_preco':
          return second.price - first.price;
        default:
          return (second.weeklySales ?? 0) - (first.weeklySales ?? 0) || second.rating - first.rating;
      }
    });

    const total = filtered.length;
    const limit = Math.max(1, Math.min(100, Math.trunc(query.limit)));
    const page = Math.max(1, Math.trunc(query.page));
    const offset = (page - 1) * limit;
    const brands = [...new Set(this.products()
      .map((product) => product.brand)
      .filter((brand): brand is NonNullable<ProductModel['brand']> => Boolean(brand && brand !== 'none')))]
      .sort((first, second) => first.localeCompare(second, 'pt-BR'));
    const categoryCounts = Object.fromEntries(
      this.getProductCategories().map((category) => [
        category,
        this.products().filter((product) => product.category === category).length,
      ]),
    );

    return {
      items: filtered.slice(offset, offset + limit),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      facets: {
        brands,
        maxPrice: Math.max(...this.products().map((product) => product.price), 0),
        categoryCounts,
      },
      localFallback: true,
    };
  }

  getProductCategories(): ProductCategory[] {
    return ['Agricultura de Precisão', 'Irrigação', 'Pecuária', 'Insumos', 'Ferramentas'];
  }

  addReview(productId: string, review: Omit<ReviewModel, 'id'> & { id?: string }): void {
    this.baseProducts.update((currentProducts) =>
      currentProducts.map((product) => {
        if (product.id !== productId) {
          return product;
        }

        const existingReviews = product.reviews ?? [];
        const newReview: ReviewModel = {
          id: review.id ?? `rev-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          author: review.author ?? 'Cliente AgroAgrega',
          stars: review.stars,
          text: review.text,
          createdAt: review.createdAt ?? new Date().toLocaleDateString('pt-BR'),
        };

        const updatedReviews = [newReview, ...existingReviews];
        const totalStars = updatedReviews.reduce((sum, item) => sum + item.stars, 0);
        const averageRating = Number((totalStars / updatedReviews.length).toFixed(1));

        return {
          ...product,
          rating: averageRating,
          reviews: updatedReviews,
        };
      }),
    );
    this.persistCatalog();
  }

  private scheduleNextDailyRefresh(): void {
    const now = new Date();
    const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const delay = Math.max(1000, nextDay.getTime() - now.getTime() + 1000);

    this.refreshTimer = setTimeout(() => {
      this.catalogDate.set(new Date());
      this.scheduleNextDailyRefresh();
    }, delay);
  }
}

export function applyDailyFlashOffers(
  products: ProductModel[],
  date: Date,
  offerCount = 12,
): ProductModel[] {
  const normalizedProducts = products.map((product) => ({
    ...product,
    flashOffer: false,
    flashOfferDiscount: undefined,
    flashOfferDate: undefined,
  }));
  const eligibleProducts = normalizedProducts
    .filter((product) => product.originalPrice === undefined)
    .sort((first, second) => stableProductHash(first.id) - stableProductHash(second.id));

  if (eligibleProducts.length === 0 || offerCount <= 0) {
    return normalizedProducts;
  }

  const safeOfferCount = Math.min(Math.trunc(offerCount), eligibleProducts.length);
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  const startIndex = (dayNumber * safeOfferCount) % eligibleProducts.length;
  const discountOptions = [12, 15, 18, 20, 22, 25, 28, 30];
  const dailyOffers = new Map<string, ProductModel>();
  const dateKey = formatDateKey(date);

  for (let index = 0; index < safeOfferCount; index += 1) {
    const product = eligibleProducts[(startIndex + index) % eligibleProducts.length];
    const discount = discountOptions[(dayNumber + index) % discountOptions.length];

    dailyOffers.set(product.id, {
      ...product,
      originalPrice: product.price,
      price: Number((product.price * (1 - discount / 100)).toFixed(2)),
      flashOffer: true,
      flashOfferDiscount: discount,
      flashOfferDate: dateKey,
    });
  }

  return normalizedProducts.map((product) => dailyOffers.get(product.id) ?? product);
}

export function selectDailyPopularProducts(
  products: ProductModel[],
  date: Date,
  count: number,
): ProductModel[] {
  const requestedCount = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  const safeCount = Math.min(products.length, requestedCount);

  if (safeCount === 0) return [];

  // Mantém a vitrine entre os campeões de venda sem repetir o mesmo grupo a cada quatro dias.
  const popularPool = [...products]
    .sort(
      (first, second) =>
        (second.weeklySales ?? 0) - (first.weeklySales ?? 0) ||
        second.rating - first.rating ||
        first.id.localeCompare(second.id),
    )
    .slice(0, safeCount * 4 - 1);
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  const rotationStep = popularPool.length >= safeCount * 2 + 1 ? safeCount + 1 : safeCount;
  const startIndex = (dayNumber * rotationStep) % popularPool.length;

  return Array.from(
    { length: safeCount },
    (_, index) => popularPool[(startIndex + index) % popularPool.length],
  );
}

function stableProductHash(value: string): number {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }

  return Math.abs(hash);
}

function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}
