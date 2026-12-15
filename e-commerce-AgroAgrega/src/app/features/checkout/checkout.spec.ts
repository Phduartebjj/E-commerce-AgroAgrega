import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { Cart } from '@core/services/cart/cart.service';
import { Auth } from '@core/services/auth/auth.service';
import { OrderService } from '@core/services/order/order.service';
import { OrdersApiService } from '@core/services/order/orders-api.service';
import { ShippingService } from '@core/services/shipping/shipping.service';
import { PaymentApiService } from '@core/services/payment-api.service';
import { CepService } from '@core/services/cep/cep';
import { AddressService } from '@core/services/address/address.service';

import type { CartItemModel } from '@models/cartItem';
import type { ProductModel } from '@models/product';
import type { OrderModel } from '@models/order';
import type { CouponModel } from '@models/coupon';
import type { ShippingOption } from '@models/shipping';
import { OrderPaymentMethod, OrderStatus } from '@models/order';

import {
  addBusinessDays,
  CheckoutComponent,
  formatDigitableLine,
  getDeliveryEstimate,
} from './checkout';

const API_PRODUCT: ProductModel = {
  id: '665f1a2b3c4d5e6f7a8b9c0d',
  title: 'Produto de teste',
  price: 100,
  description: 'Produto utilizado nos testes do checkout.',
  category: 'Insumos',
  images: ['/assets/test-product.webp'],
  rating: 5,
  stock: 20,
};

const SHIPPING_OPTIONS: ShippingOption[] = [
  {
    id: 'economic',
    carrier: 'AgroAgrega',
    service: 'Entrega econômica',
    price: 12.9,
    deliveryDays: { min: 3, max: 6 },
  },
  {
    id: 'express',
    carrier: 'AgroAgrega',
    service: 'Entrega expressa',
    price: 27.95,
    deliveryDays: { min: 2, max: 3 },
  },
];

function makeOrder(): OrderModel {
  return {
    id: '665f1a2b3c4d5e6f7a8b9c0e',
    userId: 'checkout-user',
    customerName: 'Pessoa Teste',
    items: [
      {
        productId: API_PRODUCT.id,
        name: API_PRODUCT.title,
        imgSrc: API_PRODUCT.images[0],
        price: API_PRODUCT.price,
        quantity: 2,
        subtotal: 200,
      },
    ],
    subtotal: 200,
    discount: 0,
    shipping: 12.9,
    total: 212.9,
    status: OrderStatus.Pending,
    createdAt: '2026-12-15T12:00:00.000Z',
    paymentMethod: OrderPaymentMethod.Pix,
    shippingOption: 'economic',
    address: {
      fullName: 'Pessoa Teste',
      cep: '01310100',
      address: 'Avenida Paulista',
      number: '100',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    },
  };
}

describe('Checkout', () => {
  let component: CheckoutComponent;
  let fixture: ComponentFixture<CheckoutComponent>;

  let cartItems: ReturnType<typeof signal<CartItemModel[]>>;
  let activeCoupon: ReturnType<typeof signal<CouponModel | null>>;
  let authenticated: boolean;

  let createApiOrder: ReturnType<typeof vi.fn>;
  let createPreference: ReturnType<typeof vi.fn>;
  let paymentApiEnabled: boolean;
  let quoteCart: ReturnType<typeof vi.fn>;
  let removeCoupon: ReturnType<typeof vi.fn>;
  let removeSelectedItems: ReturnType<typeof vi.fn>;
  let localCreateOrder: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    document.cookie = 'auth_token=; max-age=0; path=/';

    cartItems = signal<CartItemModel[]>([]);
    activeCoupon = signal<CouponModel | null>(null);
    authenticated = true;
    paymentApiEnabled = false;

    createApiOrder = vi.fn(() => of(makeOrder()));
    createPreference = vi.fn(() =>
      of({
        preferenceId: 'preference-123',
        init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123',
      }),
    );
    quoteCart = vi.fn(() => of(SHIPPING_OPTIONS));
    removeCoupon = vi.fn(() => activeCoupon.set(null));
    removeSelectedItems = vi.fn(() => cartItems.set([]));
    localCreateOrder = vi.fn();

    const selectedSubtotal = computed(() =>
      cartItems().reduce(
        (total, item) => total + item.product.price * item.quantity,
        0,
      ),
    );

    const selectedCouponDiscount = computed(() => {
      const coupon = activeCoupon();

      return coupon
        ? (selectedSubtotal() * coupon.discountPercentage) / 100
        : 0;
    });

    const selectedTotal = computed(() =>
      Math.max(0, selectedSubtotal() - selectedCouponDiscount()),
    );

    const cartMock = {
      selectedCartItems: computed(() => cartItems()),
      selectedSubtotal,
      selectedCouponDiscount,
      selectedPixDiscount: computed(() => selectedTotal() * 0.1),
      selectedTotal,
      coupon: activeCoupon,
      refreshCouponValidity: vi.fn(),
      removeCoupon,
      removeSelectedItems,
    };

    await TestBed.configureTestingModule({
      imports: [CheckoutComponent],
      providers: [
        provideRouter([]),
        { provide: Cart, useValue: cartMock },
        {
          provide: Auth,
          useValue: {
            getId: () => 'checkout-user',
            getName: () => 'Pessoa Teste',
            isLoggedIn: () => authenticated,
          },
        },
        {
          provide: OrderService,
          useValue: {
            createOrder: localCreateOrder,
          },
        },
        {
          provide: OrdersApiService,
          useValue: {
            createOrder: createApiOrder,
          },
        },
        {
          provide: ShippingService,
          useValue: {
            quoteCart,
          },
        },
        {
          provide: PaymentApiService,
          useValue: {
            get enabled() {
              return paymentApiEnabled;
            },
            createPreference,
          },
        },
        {
          provide: CepService,
          useValue: {
            getCep: vi.fn(),
          },
        },
        {
          provide: AddressService,
          useValue: {
            getAddresses: vi.fn(() => []),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  function addApiProduct(quantity = 2): void {
    cartItems.set([{ product: API_PRODUCT, quantity }]);
    fixture.detectChanges();
  }

  function prepareValidCheckout(): void {
    addApiProduct(2);

    component.checkoutForm.patchValue({
      fullName: 'Pessoa Teste',
      cep: '01310100',
      cellPhone: '11988887777',
      address: 'Avenida Paulista',
      number: '100',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    });

    component.selectPaymentMethod(OrderPaymentMethod.Pix);
    fixture.detectChanges();
  }

  async function enableIntegratedPayment(): Promise<void> {
    fixture.destroy();
    paymentApiEnabled = true;
    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('cria o componente', () => {
    expect(component).toBeTruthy();
  });

  it('calcula uma janela futura utilizando dias úteis', () => {
    const monday = new Date(2026, 8, 14, 12);

    expect(addBusinessDays(monday, 5).getDate()).toBe(21);
    expect(getDeliveryEstimate(monday)).toContain('21 de setembro de 2026');
    expect(getDeliveryEstimate(monday)).toContain('24 de setembro de 2026');
  });

  it('formata uma linha digitável de boleto com 47 dígitos', () => {
    const line = formatDigitableLine(
      '12345678901234567890123456789012345678901234567',
    );

    expect(line.replace(/\D/g, '')).toHaveLength(47);
    expect(line).toContain('.');
  });

  it('gera códigos demonstrativos de Pix e boleto', () => {
    component.selectPaymentMethod(OrderPaymentMethod.Pix);
    expect(component.pixCopyPasteCode).toContain('PIX-DEMONSTRACAO');

    component.selectPaymentMethod(OrderPaymentMethod.Boleto);
    expect(component.boletoBarcodeValue).toHaveLength(44);
    expect(component.boletoDigitableLine.replace(/\D/g, '')).toHaveLength(47);
  });

  it('não permite que dados inválidos do cartão bloqueiem a escolha de Pix', () => {
    component.selectPaymentMethod(OrderPaymentMethod.CreditCard);
    component.checkoutForm.controls.cardNumber.setValue('123');

    expect(component.checkoutForm.controls.cardNumber.invalid).toBe(true);

    component.selectPaymentMethod(OrderPaymentMethod.Pix);

    expect(component.checkoutForm.controls.cardNumber.disabled).toBe(true);
    expect(component.states).toContain('SP');
  });

  it('consulta o frete e permite selecionar a modalidade expressa', () => {
    addApiProduct();

    component.checkoutForm.controls.cep.setValue('01310100');
    fixture.detectChanges();

    expect(quoteCart).toHaveBeenCalledWith(
      [{ product: API_PRODUCT, quantity: 2 }],
      '01310100',
    );

    expect(component.shippingOptions()).toHaveLength(2);
    expect(component.selectedShippingOption()?.id).toBe('economic');
    expect(component.shippingCost).toBe(12.9);

    component.selectPaymentMethod(OrderPaymentMethod.Pix);
    component.selectShippingOption('express');

    expect(component.selectedShippingOption()?.id).toBe('express');
    expect(component.shippingCost).toBe(27.95);
    expect(component.totalValue).toBeCloseTo(207.95);
  });

  it('bloqueia cotação de produtos demonstrativos sem ID MongoDB', () => {
    const localProduct: ProductModel = {
      ...API_PRODUCT,
      id: 'produto-local-123',
    };

    cartItems.set([{ product: localProduct, quantity: 1 }]);
    fixture.detectChanges();

    component.checkoutForm.controls.cep.setValue('01310100');

    expect(quoteCart).not.toHaveBeenCalled();
    expect(component.shippingOptions()).toHaveLength(0);
    expect(component.shippingError()).toContain('produto demonstrativo');
  });

  it('cria um pedido Mercado Pago e redireciona após gerar a preferência', async () => {
    await enableIntegratedPayment();
    prepareValidCheckout();
    component.selectPaymentMethod(OrderPaymentMethod.MercadoPago);

    const redirect = vi
      .spyOn(component, 'redirectToPayment')
      .mockImplementation(() => {});

    component.finishOrder();

    expect(createApiOrder).toHaveBeenCalledOnce();
    expect(createApiOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentMethod: OrderPaymentMethod.MercadoPago,
        items: [
          {
            productId: API_PRODUCT.id,
            quantity: 2,
          },
        ],
      }),
    );
    expect(createApiOrder.mock.calls[0][0]).not.toHaveProperty('total');
    expect(createPreference).toHaveBeenCalledWith(makeOrder().id);
    expect(redirect).toHaveBeenCalledWith(
      'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123',
    );
    expect(removeCoupon).toHaveBeenCalledOnce();
    expect(removeSelectedItems).toHaveBeenCalledOnce();
    expect(cartItems()).toHaveLength(0);
    expect(localCreateOrder).not.toHaveBeenCalled();
  });

  it('reutiliza o pedido quando a criação da preferência falha', async () => {
    await enableIntegratedPayment();
    prepareValidCheckout();
    component.selectPaymentMethod(OrderPaymentMethod.MercadoPago);

    createPreference
      .mockReturnValueOnce(
        throwError(() => ({
          error: {
            error: {
              message: 'Pagamento temporariamente indisponível.',
            },
          },
        })),
      )
      .mockReturnValue(
        of({
          preferenceId: 'preference-123',
          init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123',
        }),
      );

    component.finishOrder();

    expect(createApiOrder).toHaveBeenCalledOnce();
    expect(createPreference).toHaveBeenCalledOnce();
    expect(cartItems()).toHaveLength(1);
    expect(removeCoupon).not.toHaveBeenCalled();
    expect(removeSelectedItems).not.toHaveBeenCalled();
    expect(component.checkoutError).toContain(
      'Pagamento temporariamente indisponível.',
    );

    const redirect = vi
      .spyOn(component, 'redirectToPayment')
      .mockImplementation(() => {});

    component.finishOrder();

    expect(createApiOrder).toHaveBeenCalledOnce();
    expect(createPreference).toHaveBeenCalledTimes(2);
    expect(createPreference).toHaveBeenLastCalledWith(makeOrder().id);
    expect(redirect).toHaveBeenCalledOnce();
    expect(removeCoupon).toHaveBeenCalledOnce();
    expect(removeSelectedItems).toHaveBeenCalledOnce();
    expect(cartItems()).toHaveLength(0);
  });

  it('não solicita preferência quando a API rejeita a criação do pedido', async () => {
    await enableIntegratedPayment();
    prepareValidCheckout();
    component.selectPaymentMethod(OrderPaymentMethod.MercadoPago);

    createApiOrder.mockReturnValue(
      throwError(() => ({
        error: {
          error: {
            message: 'Estoque insuficiente.',
          },
        },
      })),
    );

    component.finishOrder();

    expect(createApiOrder).toHaveBeenCalledOnce();
    expect(createPreference).not.toHaveBeenCalled();
    expect(cartItems()).toHaveLength(1);
    expect(removeCoupon).not.toHaveBeenCalled();
    expect(removeSelectedItems).not.toHaveBeenCalled();
    expect(component.checkoutError).toContain('Estoque insuficiente');
  });

  it('cria um pedido pela API e limpa o carrinho somente após o sucesso', () => {
    prepareValidCheckout();

    activeCoupon.set({
      code: 'AGRO20-20261215',
      discountPercentage: 20,
      campaignCode: 'AGRO20',
      validOn: '2026-12-15',
    });

    const navigate = vi.spyOn(component.router, 'navigate').mockResolvedValue(true);

    expect(component.checkoutForm.valid).toBe(true);
    expect(component.selectedShippingOption()?.id).toBe('economic');

    component.finishOrder();

    expect(createApiOrder).toHaveBeenCalledOnce();
    expect(createApiOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          {
            productId: API_PRODUCT.id,
            quantity: 2,
          },
        ],
        shippingOption: 'economic',
        couponCode: 'AGRO20-20261215',
        paymentMethod: OrderPaymentMethod.Pix,
        shippingAddress: expect.objectContaining({
          fullName: 'Pessoa Teste',
          cep: '01310100',
          city: 'São Paulo',
          state: 'SP',
        }),
      }),
    );

    expect(removeCoupon).toHaveBeenCalledOnce();
    expect(removeSelectedItems).toHaveBeenCalledOnce();
    expect(cartItems()).toHaveLength(0);
    expect(navigate).toHaveBeenCalledWith(['/orders']);
    expect(localCreateOrder).not.toHaveBeenCalled();
  });

  it('preserva o carrinho quando a API rejeita a criação do pedido', () => {
    prepareValidCheckout();

    createApiOrder.mockReturnValue(
      throwError(() => ({
        error: {
          error: {
            message: 'Estoque insuficiente.',
          },
        },
      })),
    );

    component.finishOrder();

    expect(createApiOrder).toHaveBeenCalledOnce();
    expect(cartItems()).toHaveLength(1);
    expect(removeCoupon).not.toHaveBeenCalled();
    expect(removeSelectedItems).not.toHaveBeenCalled();
    expect(component.checkoutError).toContain('Estoque insuficiente');
  });

  it('impede a criação do pedido quando o usuário não está autenticado', () => {
    prepareValidCheckout();
    authenticated = false;

    component.finishOrder();

    expect(createApiOrder).not.toHaveBeenCalled();
    expect(cartItems()).toHaveLength(1);
    expect(component.checkoutError).toContain('Entre na sua conta');
  });

  it('não cria pedido sem uma cotação de frete válida', () => {
    addApiProduct();

    component.checkoutForm.patchValue({
      fullName: 'Pessoa Teste',
      cep: '01310100',
      cellPhone: '11988887777',
      address: 'Avenida Paulista',
      number: '100',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    });

    component.selectPaymentMethod(OrderPaymentMethod.Pix);

    component.shippingOptions.set([]);
    component.selectedShippingOptionId.set(null);

    component.finishOrder();

    expect(createApiOrder).not.toHaveBeenCalled();
    expect(cartItems()).toHaveLength(1);
    expect(component.checkoutError).toContain('frete');
  });
});
