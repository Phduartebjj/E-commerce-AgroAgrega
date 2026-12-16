import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { OrdersApiService } from '@core/services/order/orders-api.service';
import { OrderModel, OrderPaymentMethod, OrderStatus } from '@models/order';
import { Orders } from './orders';

function makeOrder(overrides: Partial<OrderModel> = {}): OrderModel {
  return {
    id: '665f1a2b3c4d5e6f7a8b9c0d',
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
  let getApiOrders: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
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

  it('exibe somente pedidos da API em ordem decrescente de data', async () => {
    getApiOrders.mockReturnValue(
      of([
        makeOrder({
          id: 'api-older',
          createdAt: '2026-12-10T12:00:00.000Z',
        }),
        makeOrder({
          id: 'api-newest',
          createdAt: '2026-12-15T12:00:00.000Z',
        }),
      ]),
    );

    await createComponent();

    expect(renderedOrderIds()).toEqual(['api-newest', 'api-older']);
  });

  it('exibe mensagem amigável quando a API falha', async () => {
    getApiOrders.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' }),
      ),
    );

    await createComponent();

    const error = fixture.nativeElement.querySelector('[role="alert"]');

    expect(error?.textContent).toContain('Não foi possível carregar seus pedidos.');
    expect(error?.textContent).not.toContain('Http failure response');
    expect(renderedOrderIds()).toEqual([]);
  });
});
