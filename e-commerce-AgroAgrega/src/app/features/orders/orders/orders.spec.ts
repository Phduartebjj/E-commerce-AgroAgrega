import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { OrderService } from '@core/services/order/order.service';
import { Orders } from './orders';

// Verifica se a listagem de pedidos é criada com o serviço de pedidos.
describe('Orders', () => {
  let component: Orders;
  let fixture: ComponentFixture<Orders>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Orders],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ payment: 'success' }),
            },
          },
        },
        {
          provide: OrderService,
          useValue: {
            getOrders: () => signal([]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Orders);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('não apresenta o retorno do navegador como confirmação definitiva', () => {
    const content = fixture.nativeElement.textContent as string;

    expect(content).toContain('Retorno do Mercado Pago recebido.');
    expect(content).toContain(
      'O status do pedido será atualizado quando a API confirmar o pagamento.',
    );
    expect(content).not.toContain(
      'Seu pagamento foi confirmado pelo Mercado Pago.',
    );
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
