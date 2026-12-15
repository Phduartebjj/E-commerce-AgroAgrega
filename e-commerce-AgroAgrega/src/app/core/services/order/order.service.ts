import { isPlatformBrowser } from '@angular/common';
import { effect, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { AddressModel } from '@models/address.model';

import { CartItemModel } from '@models/cartItem';
import { OrderModel, OrderPaymentMethod, OrderStatus } from '@models/order';
import { Auth } from '../auth/auth.service';

@Injectable({
  providedIn: 'root',
})
export class OrderService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly keyOrders = 'client-orders';
  private readonly auth = inject(Auth);
  private readonly orders = signal<OrderModel[]>([]);

  constructor() {
    effect(() => {
      const userId = this.auth.currentUserId();

      if (!this.isBrowser()) {
        return;
      }

      if (!userId) {
        this.orders.set([]);
        return;
      }

      this.orders.set(this.getStorageOrders());
    });

    effect(() => {
      const userId = this.auth.currentUserId();
      const orders = this.orders();

      if (!this.isBrowser() || !userId) {
        return;
      }

      const key = this.getStorageKey();

      if (!key) {
        return;
      }

      localStorage.setItem(key, JSON.stringify(orders));
    });
  }

  getOrderById(id: string): OrderModel | undefined {
    return this.orders().find((order) => order.id === id);
  }

  getOrders() {
    return this.orders.asReadonly();
  }

  getOrdersByUserId(userId: string): OrderModel[] {
    if (!userId) {
      return [];
    }

    return this.orders().filter((order) => order.userId === userId);
  }

  private isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private getStorageKey(): string | null {
    const userId = this.auth.currentUserId();

    if (!userId) {
      return null;
    }

    return `${this.keyOrders}-${userId}`;
  }

  private getStorageOrders(): OrderModel[] {
    if (!this.isBrowser()) {
      return [];
    }

    const key = this.getStorageKey();

    if (!key) {
      return [];
    }

    const storage = localStorage.getItem(key);

    if (!storage) {
      return [];
    }

    try {
      const orders = JSON.parse(storage) as OrderModel[];

      return orders.map((order) => ({
        ...order,
        items: order.items.map((item) => ({
          ...item,
          imgSrc: this.normalizeImagePath(item.imgSrc),
        })),
      }));
    } catch (error) {
      console.error('Erro ao ler pedidos do localStorage:', error);
      return [];
    }
  }

  private normalizeImagePath(imagePath: string): string {
    const img = imagePath.replace(/\.(png|jpe?g|gif|bmp|tiff?|avif)(?=([?#]|$))/i, '.webp');

    if (/^https?:\/\//i.test(img)) {
      return img;
    }

    return `/${img.replace(/^\/+/, '')}`;
  }

  cancelOrder(orderId: string): void {
    this.orders.update((orders) =>
      orders.map((order) =>
        order.id === orderId ? { ...order, status: OrderStatus.Cancelled } : order,
      ),
    );
  }

  updateOrderStatus(orderId: string, status: OrderStatus): void {
    this.orders.update((orders) =>
      orders.map((order) => (order.id === orderId ? { ...order, status } : order)),
    );
  }

  updateOrderStatusByMercadoPagoId(mercadoPagoPreferenceId: string, status: OrderStatus): void {
    this.orders.update((orders) =>
      orders.map((order) =>
        order.mercadoPagoPreferenceId === mercadoPagoPreferenceId
          ? { ...order, status }
          : order,
      ),
    );
  }
  createOrder(
    cartItem: CartItemModel[],
    customerName: string,
    subtotal: number,
    discount: number,
    shipping: number,
    paymentMethod: OrderPaymentMethod,
    address: AddressModel,
    status: OrderStatus = OrderStatus.Pending,
    mercadoPagoPreferenceId?: string,
  ): void {
    const userId = this.auth.currentUserId();

    if (!userId) {
      console.error('Usuário não autenticado. Não é possível criar o pedido.');
      return;
    }

    // O pedido guarda uma cópia do endereço, sem o ID do cadastro original.
    const { id: _addressId, ...shippingAddress } = address;

    const newOrder: OrderModel = {
      id: globalThis.crypto.randomUUID(),
      mercadoPagoPreferenceId,
      userId,
      customerName,
      items: cartItem.map((item) => ({
        imgSrc: item.product.images[0],
        productId: item.product.id,
        name: item.product.title,
        price: item.product.price,
        quantity: item.quantity,
        subtotal: item.product.price * item.quantity,
      })),
      subtotal,
      discount,
      shipping,
      total: subtotal - discount + shipping,
      status,
      createdAt: new Date().toISOString(),
      paymentMethod,
      address: shippingAddress,
    };

    this.orders.update((orders) => [...orders, newOrder]);
  }
}
