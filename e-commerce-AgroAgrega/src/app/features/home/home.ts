import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';

import { ProductModel } from '@models/product';
import {
  CATALOG_ERROR,
  ProductCatalogQuery,
  ProductService,
} from '@core/services/product/product.service';
import { Hero } from './components/hero/hero';
import { Benefits } from './components/benefits/benefits';
import { ProductCarousel } from './components/product-carousel/product-carousel';

@Component({
  selector: 'app-home',
  imports: [Hero, Benefits, ProductCarousel],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly productService = inject(ProductService);
  private readonly destroyRef = inject(DestroyRef);

  readonly produtosDestaque = signal<ProductModel[]>([]);
  readonly maisVendidos = signal<ProductModel[]>([]);
  readonly homeLoading = signal(true);
  readonly homeError = signal('');

  constructor() {
    if (!this.productService.hasApiClient) {
      this.homeLoading.set(false);
      return;
    }

    forkJoin({
      featured: this.productService.getCatalog(this.createHomeQuery(8)),
      bestSelling: this.productService.getCatalog(this.createHomeQuery(6)),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ featured, bestSelling }) => {
          this.produtosDestaque.set(featured.items);
          this.maisVendidos.set(bestSelling.items);
          this.homeError.set('');
          this.homeLoading.set(false);
        },
        error: () => {
          this.produtosDestaque.set([]);
          this.maisVendidos.set([]);
          this.homeError.set(CATALOG_ERROR);
          this.homeLoading.set(false);
        },
      });
  }

  private createHomeQuery(limit: number): ProductCatalogQuery {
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
      limit,
    };
  }
}
