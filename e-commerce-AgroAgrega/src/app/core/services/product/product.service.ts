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
import { productsItems } from '../../data/products';
import { EMPTY, Observable, catchError, expand, map, of, reduce, throwError } from 'rxjs';
import { ProductCategory, ProductModel, ReviewModel } from '../../../models/product';
import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';

export const CATALOG_ERROR = 'Não foi possível carregar os produtos.';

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
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private readonly products = computed(() =>
    applyDailyFlashOffers(this.baseProducts(), this.catalogDate()),
  );

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.scheduleNextDailyRefresh();
      this.destroyRef.onDestroy(() => clearTimeout(this.refreshTimer));
    }
  }

  getProducts() {
    return this.products;
  }

  get hasApiClient(): boolean {
    return this.http !== null && isPlatformBrowser(this.platformId);
  }

  getCatalog(query: ProductCatalogQuery): Observable<ProductCatalogResponse> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error(CATALOG_ERROR));
    }

    let params = new HttpParams()
      .set('sort', this.toApiSort(query.sort))
      .set('page', String(query.page))
      .set('limit', Math.min(query.limit, 100));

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
          };
        }),
      );
  }

  getProductDetails(id: string): Observable<ProductModel> {
    if (!this.http || !isPlatformBrowser(this.platformId)) {
      return throwError(() => new Error('Não foi possível carregar o produto.'));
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

  getCatalogApi(): Observable<ProductModel[]> {
    const fetchPage = (page: number) => this.getCatalog({
      category: 'Todos', search: '', brands: [], maxPrice: Infinity, minRating: 0,
      offers: false, offerTab: 'all', sort: 'mais_vendidos', page, limit: 100,
    });

    return fetchPage(1).pipe(
      expand(({ pagination, items }) =>
        items.length && pagination.page < pagination.totalPages
          ? fetchPage(pagination.page + 1)
          : EMPTY,
      ),
      reduce((all, page) => {
        all.push(...page.items);
        return all;
      }, [] as ProductModel[]),
    );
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
