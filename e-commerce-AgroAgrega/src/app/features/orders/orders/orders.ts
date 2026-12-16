import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';

import { OrdersApiService } from '@core/services/order/orders-api.service';
import { getApiErrorMessage } from '@core/utils/api-error-message';
import type { OrderModel } from '@models/order';

import { OrderComponent } from './order/order';

@Component({
  selector: 'app-orders',
  imports: [OrderComponent, RouterLink],
  templateUrl: './orders.html',
  styleUrl: './orders.css',
})
export class Orders {
  private readonly ordersApiService = inject(OrdersApiService);
  private readonly apiOrders = signal<OrderModel[]>([]);

  protected readonly orders = computed(() =>
    [...this.apiOrders()].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    ),
  );

  protected readonly ordersLoading = signal(false);
  protected readonly ordersError = signal('');
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly paymentStatus = this.route.snapshot.queryParamMap.get('payment');

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.loadApiOrders();

  }

  private loadApiOrders(): void {
    this.ordersLoading.set(true);
    this.ordersError.set('');

    this.ordersApiService
      .getOrders()
      .pipe(
        catchError((error: unknown) => {
          this.ordersError.set(
            getApiErrorMessage(error, 'Não foi possível carregar seus pedidos. Tente novamente.'),
          );

          return of([] as OrderModel[]);
        }),
        finalize(() => this.ordersLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((orders) => {
        this.apiOrders.set(orders);
      });
  }
}
