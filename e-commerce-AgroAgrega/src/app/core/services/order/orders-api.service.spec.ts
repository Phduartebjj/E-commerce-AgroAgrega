import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { OrderPaymentMethod, OrderStatus } from '../../../models/order';
import { OrdersApiService } from './orders-api.service';

describe('OrdersApiService', () => {
  let service: OrdersApiService;
  let http: HttpTestingController;

  const apiUrl = `${environment.apiUrl.replace(/\/+$/, '')}/orders`;

  const apiOrder = {
    _id: '665f00000000000000000001',
    userId: '665f00000000000000000002',
    paymentMethod: 'PIX' as const,
    shippingOption: 'economic' as const,
    status: 'PENDING' as const,
    items: [
      {
        productId: '665f00000000000000000003',
        title: 'Sensor de umidade',
        image: 'sensor.webp',
        quantity: 2,
        unitPriceCents: 5000,
        subtotalCents: 10000,
      },
    ],
    subtotalCents: 10000,
    discountCents: 1000,
    shippingCents: 1200,
    totalCents: 10200,
    couponCode: 'AGRO20',
    shippingAddress: {
      fullName: 'Cliente Agro',
      cep: '01001000',
      address: 'Praça da Sé',
      number: '100',
      neighborhood: 'Sé',
      city: 'São Paulo',
      state: 'SP',
      complement: 'Apartamento 10',
    },
    createdAt: '2026-12-15T10:00:00.000Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(OrdersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('cria pedido enviando somente os dados aceitos pela API', () => {
    let result: ReturnType<(typeof service)['createOrder']> extends import('rxjs').Observable<
      infer T
    >
      ? T | undefined
      : never;

    service
      .createOrder({
        items: [
          {
            productId: apiOrder.items[0].productId,
            quantity: 2,
          },
        ],
        shippingAddress: {
          id: 'saved-address-id',
          fullName: 'Cliente Agro',
          cep: '01001-000',
          address: 'Praça da Sé',
          number: '100',
          neighborhood: 'Sé',
          city: 'São Paulo',
          state: 'sp',
          complement: 'Apartamento 10',
        },
        shippingOption: 'economic',
        couponCode: ' agro20 ',
        paymentMethod: OrderPaymentMethod.Pix,
      })
      .subscribe((order) => {
        result = order;
      });

    const request = http.expectOne(apiUrl);

    expect(request.request.method).toBe('POST');

    expect(request.request.body).toEqual({
      items: [
        {
          productId: apiOrder.items[0].productId,
          quantity: 2,
        },
      ],
      shippingAddress: {
        fullName: 'Cliente Agro',
        cep: '01001000',
        address: 'Praça da Sé',
        number: '100',
        neighborhood: 'Sé',
        city: 'São Paulo',
        state: 'SP',
        complement: 'Apartamento 10',
      },
      couponCode: 'AGRO20',
      shippingOption: 'economic',
      paymentMethod: 'PIX',
    });

    request.flush({
      success: true,
      data: apiOrder,
    });

    expect(result).toMatchObject({
      id: apiOrder._id,
      userId: apiOrder.userId,
      customerName: 'Cliente Agro',
      subtotal: 100,
      discount: 10,
      shipping: 12,
      total: 102,
      status: OrderStatus.Pending,
      shippingOption: 'economic',
      paymentMethod: OrderPaymentMethod.Pix,
      items: [
        {
          productId: apiOrder.items[0].productId,
          name: 'Sensor de umidade',
          imgSrc: 'sensor.webp',
          price: 50,
          quantity: 2,
          subtotal: 100,
        },
      ],
    });

    expect(result?.address).toEqual(apiOrder.shippingAddress);
    expect(result?.address).not.toHaveProperty('id');
  });

  it('lista pedidos e converte todos os registros da API', () => {
    let result: unknown;

    service.getOrders().subscribe((orders) => {
      result = orders;
    });

    const request = http.expectOne(apiUrl);

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: [apiOrder],
    });

    expect(result).toHaveLength(1);
    expect((result as Array<{ id: string }>)[0].id).toBe(apiOrder._id);
  });

  it('consulta um pedido pelo ID', () => {
    let result: { id: string } | undefined;

    service.getOrderById(apiOrder._id).subscribe((order) => {
      result = order;
    });

    const request = http.expectOne(`${apiUrl}/${encodeURIComponent(apiOrder._id)}`);

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: apiOrder,
    });

    expect(result?.id).toBe(apiOrder._id);
  });

  it('cria pedido usando a opção de frete expressa', () => {
    let result: { shippingOption?: string } | undefined;

    service
      .createOrder({
        items: [
          {
            productId: apiOrder.items[0].productId,
            quantity: 2,
          },
        ],
        shippingAddress: {
          id: 'saved-address-id',
          fullName: 'Cliente Agro',
          cep: '01001-000',
          address: 'Praça da Sé',
          number: '100',
          neighborhood: 'Sé',
          city: 'São Paulo',
          state: 'SP',
        },
        shippingOption: 'express',
        paymentMethod: OrderPaymentMethod.Pix,
      })
      .subscribe((order) => {
        result = order;
      });

    const request = http.expectOne(apiUrl);

    expect(request.request.method).toBe('POST');
    expect(request.request.body.shippingOption).toBe('express');

    request.flush({
      success: true,
      data: {
        ...apiOrder,
        shippingOption: 'express',
      },
    });

    expect(result?.shippingOption).toBe('express');
  });

  it('cria e mapeia um pedido Mercado Pago', () => {
    service.createOrder({
      items: [{ productId: apiOrder.items[0].productId, quantity: 2 }],
      shippingAddress: { id: 'saved-address-id', ...apiOrder.shippingAddress },
      shippingOption: 'economic',
      paymentMethod: OrderPaymentMethod.MercadoPago,
    }).subscribe(order => expect(order.paymentMethod).toBe(OrderPaymentMethod.MercadoPago));
    const request = http.expectOne(apiUrl);
    expect(request.request.body.paymentMethod).toBe('MERCADO_PAGO');
    request.flush({ success: true, data: { ...apiOrder, paymentMethod: 'MERCADO_PAGO' } });
  });

  it('solicita cancelamento e devolve o pedido atualizado', () => {
    let result: { status: OrderStatus } | undefined;

    service.cancelOrder(apiOrder._id).subscribe((order) => {
      result = order;
    });

    const request = http.expectOne(`${apiUrl}/${encodeURIComponent(apiOrder._id)}/cancel`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();

    request.flush({
      success: true,
      data: {
        ...apiOrder,
        status: 'CANCELLED',
      },
    });

    expect(result?.status).toBe(OrderStatus.Cancelled);
  });

  it('rejeita uma resposta sem o envelope esperado da API', () => {
    let errorMessage = '';

    service.getOrders().subscribe({
      error: (error: Error) => {
        errorMessage = error.message;
      },
    });

    http.expectOne(apiUrl).flush({
      success: true,
      data: null,
    });

    expect(errorMessage).toContain('lista de pedidos inválida');
  });
});
