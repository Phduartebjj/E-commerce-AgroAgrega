import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { OrdersApiService } from '@core/services/order/orders-api.service';
import { OrderService } from '@core/services/order/order.service';
import { PaymentApiService } from '@core/services/payment-api.service';
import { OrderModel, OrderPaymentMethod, OrderStatus } from '@models/order';
import { Orders } from './orders';

function makeOrder(overrides: Partial<OrderModel> = {}): OrderModel {
  return {
    id: 'local-order-1',
    userId: 'user-1',
    customerName: 'Pessoa Teste',
    items: [
      {
        productId: '665f1a2b3c4d5e6f7a8b9c0d',
        name: 'Produto de teste',
        imgSrc: '/assets/test-product.webp',
        price: 100,
        quantity: 1,
        subtotal: 100,
      },
    ],
    subtotal: 100,
    discount: 0,
    shipping: 10,
    total: 110,
    status: OrderStatus.Pending,
    createdAt: '2026-12-10T12:00:00.000Z',
    paymentMethod: OrderPaymentMethod.Pix,
    address: {
      fullName: 'Pessoa Teste',
      cep: '21060903',
      address: 'Rua de Teste',
      number: '100',
      neighborhood: 'Centro',
      city: 'Rio de Janeiro',
      state: 'RJ',
    },
    ...overrides,
  };
}

describe('Orders', () => {
  let fixture: ComponentFixture<Orders>;
  let localOrders: ReturnType<typeof signal<OrderModel[]>>;
  let getApiOrders: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localOrders = signal<OrderModel[]>([makeOrder()]);
    getApiOrders = vi.fn(() => of([] as OrderModel[]));

    await TestBed.configureTestingModule({
      imports: [Orders],
      providers: [
        provideRouter([]),
        {
          provide: OrdersApiService,
          useValue: {
            getOrders: getApiOrders,
          },
        },
        {
          provide: OrderService,
          useValue: {
            getOrders: () => localOrders,
            updateOrderStatusByMercadoPagoId: vi.fn(),
          },
        },
        {
          provide: PaymentApiService,
          useValue: {
            enabled: false,
          },
        },
      ],
    }).compileComponents();
  });

  async function createComponent(): Promise<void> {
    fixture = TestBed.createComponent(Orders);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function renderedOrderIds(): string[] {
    const elements = fixture.nativeElement.querySelectorAll('.order-id');

    return Array.from(elements as NodeListOf<HTMLElement>).map(
      (element) => element.textContent?.trim() ?? '',
    );
  }

  it('cria o componente', async () => {
    await createComponent();

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('combina pedidos locais e da API sem duplicar IDs e ordena por data', async () => {
    localOrders.set([
      makeOrder({
        id: 'local-older',
        createdAt: '2026-12-10T12:00:00.000Z',
      }),
      makeOrder({
        id: 'shared-order',
        createdAt: '2026-12-11T12:00:00.000Z',
      }),
    ]);

    getApiOrders.mockReturnValue(
      of([
        makeOrder({
          id: 'shared-order',
          createdAt: '2026-12-14T12:00:00.000Z',
          total: 250,
        }),
        makeOrder({
          id: 'api-newest',
          createdAt: '2026-12-15T12:00:00.000Z',
        }),
      ]),
    );

    await createComponent();

    expect(renderedOrderIds()).toEqual(['api-newest', 'shared-order', 'local-older']);

    expect(renderedOrderIds().filter((id) => id === 'shared-order')).toHaveLength(1);
  });

  it('preserva pedidos locais e informa erro quando a API falha', async () => {
    getApiOrders.mockReturnValue(throwError(() => new Error('Falha ao consultar pedidos.')));

    await createComponent();

    expect(renderedOrderIds()).toContain('local-order-1');

    const error = fixture.nativeElement.querySelector('[role="alert"]');
    expect(error?.textContent).toContain('Falha ao consultar pedidos.');
  });
});
