import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { OrderService } from '@core/services/order/order.service';
import { OrdersApiService } from '@core/services/order/orders-api.service';
import { ReceiptService } from '@core/services/receipt/receipt';
import { OrderModel, OrderPaymentMethod, OrderStatus } from '@models/order';

import { OrderDetails } from './order-details';

function makeOrder(overrides: Partial<OrderModel> = {}): OrderModel {
  return {
    id: '665f1a2b3c4d5e6f7a8b9c0d',
    userId: 'user-1',
    customerName: 'Pessoa Teste',
    items: [
      {
        productId: '665f1a2b3c4d5e6f7a8b9c0e',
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
    createdAt: '2026-12-15T12:00:00.000Z',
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

describe('OrderDetails', () => {
  let component: OrderDetails;
  let fixture: ComponentFixture<OrderDetails>;
  let routeId: string;
  let localOrder: OrderModel | undefined;

  let getApiOrder: ReturnType<typeof vi.fn>;
  let cancelApiOrder: ReturnType<typeof vi.fn>;
  let cancelLocalOrder: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    routeId = '665f1a2b3c4d5e6f7a8b9c0d';
    localOrder = undefined;

    const remoteOrder = makeOrder({ id: routeId });

    getApiOrder = vi.fn(() => of(remoteOrder));
    cancelApiOrder = vi.fn(() =>
      of(makeOrder({ id: routeId, status: OrderStatus.Cancelled })),
    );
    cancelLocalOrder = vi.fn();

    await TestBed.configureTestingModule({
      imports: [OrderDetails],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'id' ? routeId : null),
              },
            },
          },
        },
        {
          provide: OrdersApiService,
          useValue: {
            getOrderById: getApiOrder,
            cancelOrder: cancelApiOrder,
          },
        },
        {
          provide: OrderService,
          useValue: {
            getOrderById: (id: string) =>
              localOrder?.id === id ? localOrder : undefined,
            cancelOrder: cancelLocalOrder,
          },
        },
        {
          provide: ReceiptService,
          useValue: {
            generateReceipt: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OrderDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('cria o componente', () => {
    expect(component).toBeTruthy();
  });

  it('carrega os detalhes de um pedido remoto pela API', () => {
    expect(getApiOrder).toHaveBeenCalledWith(routeId);
    expect(component.order()?.id).toBe(routeId);
  });

  it('não consulta a API para um pedido demonstrativo local', async () => {
    routeId = 'pedido-local-123';
    localOrder = makeOrder({ id: routeId });

    // Desconsidera a chamada feita pelo componente inicial do beforeEach.
    getApiOrder.mockClear();

    // Cria uma nova instância usando o identificador local.
    fixture.destroy();
    fixture = TestBed.createComponent(OrderDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.order()?.id).toBe(routeId);
    expect(getApiOrder).not.toHaveBeenCalled();
  });

  it('cancela um pedido remoto pela API e atualiza o status', () => {
    component.cancelOrder(routeId);

    expect(cancelApiOrder).toHaveBeenCalledWith(routeId);
    expect(component.order()?.status).toBe(OrderStatus.Cancelled);
  });

  it('não permite cancelar um pedido já enviado', () => {
    const shippedOrder = makeOrder({
      id: routeId,
      status: OrderStatus.Shipped,
    });

    getApiOrder.mockReturnValue(of(shippedOrder));

    fixture.destroy();
    fixture = TestBed.createComponent(OrderDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.canCancel()).toBe(false);

    component.cancelOrder(routeId);

    expect(cancelApiOrder).not.toHaveBeenCalled();
  });

  it('não permite cancelar um pedido confirmado', () => {
    const confirmedOrder = makeOrder({
      id: routeId,
      status: OrderStatus.Confirmed,
    });

    getApiOrder.mockReturnValue(of(confirmedOrder));

    fixture.destroy();
    fixture = TestBed.createComponent(OrderDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.canCancel()).toBe(false);

    component.cancelOrder(routeId);

    expect(cancelApiOrder).not.toHaveBeenCalled();
  });

  it('informa quando a consulta remota falha', () => {
    getApiOrder.mockReturnValue(
      throwError(() => new Error('Falha de conexão')),
    );

    fixture.destroy();
    fixture = TestBed.createComponent(OrderDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.order()).toBeUndefined();
    expect(component.error()).toContain('Não foi possível carregar');
  });
  it('exibe erro quando o cancelamento remoto falha', () => {
    cancelApiOrder.mockReturnValue(
      throwError(() => new Error('Falha de cancelamento')),
    );

    component.cancelOrder(routeId);
    fixture.detectChanges();

    expect(component.actionError()).toBeTruthy();
    expect(component.cancelling()).toBe(false);

    const alert = fixture.nativeElement.querySelector('[role="alert"]');

    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain(component.actionError());
  });
});
