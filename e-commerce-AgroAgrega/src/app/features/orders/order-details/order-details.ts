import { DatePipe, isPlatformBrowser } from '@angular/common';
import { Component, computed, DestroyRef, inject, PLATFORM_ID, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, catchError, finalize } from 'rxjs';

import { OrderService } from '@core/services/order/order.service';
import { OrdersApiService } from '@core/services/order/orders-api.service';
import { OrderModel, OrderStatus } from '@models/order';
import { PrecoFormatadoPipe } from '@shared/pipes/preco-formatado-pipe';
import { ReceiptService } from '@core/services/receipt/receipt';

import { OrderDetailsCard } from './order-details-card/order-details-card';

@Component({
  selector: 'app-order-details',
  imports: [DatePipe, PrecoFormatadoPipe, OrderDetailsCard, RouterLink],
  templateUrl: './order-details.html',
  styleUrl: './order-details.css',
})
export class OrderDetails {
  private readonly route = inject(ActivatedRoute);
  private readonly orderService = inject(OrderService);
  private readonly ordersApiService = inject(OrdersApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  readonly receiptService = inject(ReceiptService);
  readonly orderId = this.route.snapshot.paramMap.get('id');

  private readonly localOrder = computed(() =>
    this.orderId ? this.orderService.getOrderById(this.orderId) : undefined,
  );

  private readonly apiOrder = signal<OrderModel | null>(null);

  readonly order = computed(() => this.localOrder() ?? this.apiOrder() ?? undefined);

  readonly loading = signal(false);
  readonly cancelling = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');

  readonly canCancel = computed(() => {
    const status = this.order()?.status;

    return status === OrderStatus.Pending || status === OrderStatus.Confirmed;
  });

  constructor() {
    if (!this.orderId) {
      this.error.set('Identificador do pedido não informado.');
      return;
    }

    // Pedidos antigos de demonstração continuam usando o serviço local.
    if (this.localOrder()) {
      return;
    }

    // Só IDs MongoDB válidos podem ser consultados na API.
    if (!/^[0-9a-fA-F]{24}$/.test(this.orderId)) {
      this.error.set('Pedido não encontrado.');
      return;
    }

    if (isPlatformBrowser(this.platformId)) {
      this.loadRemoteOrder();
    }
  }

  generateReceipt(): void {
    const order = this.order();

    if (!order) {
      return;
    }

    this.receiptService.generateReceipt(order);
  }

  cancelOrder(orderId: string): void {
    const currentOrder = this.order();

    if (!currentOrder || currentOrder.id !== orderId || !this.canCancel() || this.cancelling()) {
      return;
    }

    this.actionError.set('');

    // Pedidos locais permanecem sob responsabilidade do OrderService.
    if (this.localOrder()) {
      this.orderService.cancelOrder(orderId);
      return;
    }

    this.cancelling.set(true);

    this.ordersApiService
      .cancelOrder(orderId)
      .pipe(
        catchError((error: unknown) => {
          this.actionError.set(
            getApiErrorMessage(error, 'Não foi possível cancelar o pedido. Tente novamente.'),
          );

          return EMPTY;
        }),
        finalize(() => this.cancelling.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((updatedOrder) => {
        this.apiOrder.set(updatedOrder);
      });
  }

  private loadRemoteOrder(): void {
    const id = this.orderId;

    if (!id) {
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.ordersApiService
      .getOrderById(id)
      .pipe(
        catchError(() => {
          this.error.set(
            'Não foi possível carregar este pedido. Verifique se ele existe e pertence à sua conta.',
          );

          return EMPTY;
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((order) => {
        this.apiOrder.set(order);
      });
  }
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error !== 'object' || error === null || !('error' in error)) {
    return fallback;
  }

  const response = error.error;

  if (typeof response !== 'object' || response === null) {
    return fallback;
  }

  const nestedError = 'error' in response ? response.error : undefined;
  const directMessage = 'message' in response ? response.message : undefined;

  const message =
    typeof nestedError === 'object' && nestedError !== null && 'message' in nestedError
      ? nestedError.message
      : directMessage;

  return typeof message === 'string' && message.trim() ? message : fallback;
}
