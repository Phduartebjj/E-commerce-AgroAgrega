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
import { OrderService } from '@core/services/order/order.service';
import type { OrderModel } from '@models/order';

import { OrderComponent } from './order/order';

@Component({
  selector: 'app-orders',
  imports: [OrderComponent, RouterLink],
  templateUrl: './orders.html',
  styleUrl: './orders.css',
})
export class Orders {
  private readonly orderService = inject(OrderService);
  private readonly ordersApiService = inject(OrdersApiService);

  private readonly localOrders = this.orderService.getOrders();
  private readonly apiOrders = signal<OrderModel[]>([]);

  protected readonly orders = computed(() => {
    const merged = new Map<string, OrderModel>();

    for (const order of this.localOrders()) {
      merged.set(order.id, order);
    }

    for (const order of this.apiOrders()) {
      merged.set(order.id, order);
    }

    return [...merged.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  });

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
            error instanceof Error ? error.message : 'Não foi possível carregar os pedidos da API.',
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
