import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, timeout } from 'rxjs';

import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';
import { OrderModel, OrderPaymentMethod, OrderStatus } from '../../../models/order';
import type { AddressModel } from '../../../models/address.model';
import type { ShippingOptionId } from '../../../models/shipping';

type ApiPaymentMethod = 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BOLETO' | 'MERCADO_PAGO';
type SupportedOrderPaymentMethod = OrderPaymentMethod;

type ApiOrderStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'SHIPPED' | 'DELIVERED';

interface CreateOrderInput {
  items: Array<{
    productId: string;
    quantity: number;
  }>;
  shippingAddress: AddressModel;
  shippingOption: ShippingOptionId;
  couponCode?: string | null;
  paymentMethod: SupportedOrderPaymentMethod;
}

interface CreateOrderRequest {
  items: CreateOrderInput['items'];
  shippingAddress: Omit<AddressModel, 'id'>;
  shippingOption: ShippingOptionId;
  couponCode?: string;
  paymentMethod: ApiPaymentMethod;
}

interface ApiOrderItem {
  productId: string;
  title: string;
  image: string;
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
}

interface ApiOrderRecord {
  _id: string;
  userId: string;
  paymentMethod: ApiPaymentMethod;
  shippingOption?: ShippingOptionId;
  status: ApiOrderStatus;
  items: ApiOrderItem[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  couponCode?: string;
  shippingAddress: Omit<AddressModel, 'id'>;
  createdAt: string;
}

const PAYMENT_METHOD_TO_API: Record<SupportedOrderPaymentMethod, ApiPaymentMethod> = {
  [OrderPaymentMethod.Pix]: 'PIX',
  [OrderPaymentMethod.CreditCard]: 'CREDIT_CARD',
  [OrderPaymentMethod.DebitCard]: 'DEBIT_CARD',
  [OrderPaymentMethod.Boleto]: 'BOLETO',
  [OrderPaymentMethod.MercadoPago]: 'MERCADO_PAGO',
};

const PAYMENT_METHOD_FROM_API: Record<ApiPaymentMethod, SupportedOrderPaymentMethod> = {
  PIX: OrderPaymentMethod.Pix,
  CREDIT_CARD: OrderPaymentMethod.CreditCard,
  DEBIT_CARD: OrderPaymentMethod.DebitCard,
  BOLETO: OrderPaymentMethod.Boleto,
  MERCADO_PAGO: OrderPaymentMethod.MercadoPago,
};

const ORDER_STATUS_FROM_API: Record<ApiOrderStatus, OrderStatus> = {
  PENDING: OrderStatus.Pending,
  CONFIRMED: OrderStatus.Confirmed,
  CANCELLED: OrderStatus.Cancelled,
  SHIPPED: OrderStatus.Shipped,
  DELIVERED: OrderStatus.Delivered,
};

@Injectable({
  providedIn: 'root',
})
export class OrdersApiService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl.replace(/\/+$/, '')}/orders`;

  createOrder(input: CreateOrderInput): Observable<OrderModel> {
    const couponCode = input.couponCode?.trim().toUpperCase();

    const request: CreateOrderRequest = {
      items: input.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      })),

      shippingAddress: {
        fullName: input.shippingAddress.fullName.trim(),
        cep: input.shippingAddress.cep.replace(/\D/g, ''),
        address: input.shippingAddress.address.trim(),
        number: input.shippingAddress.number.trim(),
        neighborhood: input.shippingAddress.neighborhood.trim(),
        city: input.shippingAddress.city.trim(),
        state: input.shippingAddress.state.trim().toUpperCase(),
        ...(input.shippingAddress.complement?.trim()
          ? { complement: input.shippingAddress.complement.trim() }
          : {}),
        ...(input.shippingAddress.referencePoint?.trim()
          ? { referencePoint: input.shippingAddress.referencePoint.trim() }
          : {}),
      },

      ...(couponCode ? { couponCode } : {}),

      shippingOption: input.shippingOption,
      paymentMethod: PAYMENT_METHOD_TO_API[input.paymentMethod],
    };

    return this.http.post<ApiSuccessResponse<ApiOrderRecord>>(this.apiUrl, request).pipe(
      timeout(15000),
      map((response) => this.unwrapOrder(response, 'criação')),
    );
  }

  getOrders(): Observable<OrderModel[]> {
    return this.http.get<ApiSuccessResponse<ApiOrderRecord[]>>(this.apiUrl).pipe(
      timeout(10000),
      map((response) => {
        if (response?.success !== true || !Array.isArray(response.data)) {
          throw new Error('A API retornou uma lista de pedidos inválida.');
        }

        return response.data.map((order) => this.mapApiOrder(order));
      }),
    );
  }

  getOrderById(id: string): Observable<OrderModel> {
    return this.http
      .get<ApiSuccessResponse<ApiOrderRecord>>(`${this.apiUrl}/${encodeURIComponent(id)}`)
      .pipe(
        timeout(10000),
        map((response) => this.unwrapOrder(response, 'consulta')),
      );
  }

  cancelOrder(id: string): Observable<OrderModel> {
    return this.http
      .post<ApiSuccessResponse<ApiOrderRecord>>(
        `${this.apiUrl}/${encodeURIComponent(id)}/cancel`,
        null,
      )
      .pipe(
        timeout(10000),
        map((response) => this.unwrapOrder(response, 'cancelamento')),
      );
  }

  private unwrapOrder(response: ApiSuccessResponse<ApiOrderRecord>, operation: string): OrderModel {
    if (response?.success !== true || !response.data) {
      throw new Error(`A API retornou uma resposta inválida durante a ${operation} do pedido.`);
    }

    return this.mapApiOrder(response.data);
  }

  private mapApiOrder(order: ApiOrderRecord): OrderModel {
    const paymentMethod = PAYMENT_METHOD_FROM_API[order.paymentMethod];
    const status = ORDER_STATUS_FROM_API[order.status];

    if (!paymentMethod || !status) {
      throw new Error('A API retornou um status ou método de pagamento desconhecido.');
    }

    return {
      id: order._id,
      userId: order.userId,
      customerName: order.shippingAddress.fullName,

      items: order.items.map((item) => ({
        productId: item.productId,
        name: item.title,
        imgSrc: item.image,
        price: item.unitPriceCents / 100,
        quantity: item.quantity,
        subtotal: item.subtotalCents / 100,
      })),

      subtotal: order.subtotalCents / 100,
      discount: order.discountCents / 100,
      shipping: order.shippingCents / 100,
      total: order.totalCents / 100,

      ...(order.shippingOption ? { shippingOption: order.shippingOption } : {}),
      status,
      createdAt: order.createdAt,
      paymentMethod,

      address: {
        fullName: order.shippingAddress.fullName,
        cep: order.shippingAddress.cep,
        address: order.shippingAddress.address,
        number: order.shippingAddress.number,
        neighborhood: order.shippingAddress.neighborhood,
        city: order.shippingAddress.city,
        state: order.shippingAddress.state,
        ...(order.shippingAddress.complement
          ? { complement: order.shippingAddress.complement }
          : {}),
        ...(order.shippingAddress.referencePoint
          ? { referencePoint: order.shippingAddress.referencePoint }
          : {}),
      },
    };
  }
}
