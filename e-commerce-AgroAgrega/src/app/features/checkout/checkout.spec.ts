import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { provideRouter } from '@angular/router';
import { Cart } from '@core/services/cart/cart.service';
import { Auth } from '@core/services/auth/auth.service';
import { ProductService } from '@core/services/product/product.service';
import { OrderService } from '@core/services/order/order.service';
import { PaymentApiService } from '@core/services/payment-api.service';
import { vi } from 'vitest';

import {
  addBusinessDays,
  CheckoutComponent,
  formatDigitableLine,
  getDeliveryEstimate,
} from './checkout';

// Verifica o checkout, o cálculo de entrega e a formatação do boleto.
describe('Checkout', () => {
  let component: CheckoutComponent;
  let fixture: ComponentFixture<CheckoutComponent>;

  beforeEach(async () => {
    localStorage.clear();
    document.cookie = 'auth_token=; max-age=0; path=/';
    await TestBed.configureTestingModule({
      imports: [CheckoutComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it.each([200, 409])('confirma AGRO20 somente ao finalizar e trata HTTP %i', status => {
    const http = TestBed.inject(HttpTestingController);
    const cart = TestBed.inject(Cart);
    const orders = TestBed.inject(OrderService);
    vi.spyOn(component.router, 'navigate').mockResolvedValue(true);
    TestBed.inject(Auth).currentUserId.set('buyer');
    fixture.detectChanges();
    const product = { id: 'a'.repeat(24), priceCents: 10000, title: 'Sensor', images: [] };
    http.expectOne(environment.apiUrl + '/cart').flush({
      success: true, data: { items: [{ product, quantity: 1 }] },
    });
    const preview = {success:true, data:{code:'AGRO20',discountPercent:20,discountCents:2000}};
    cart.applyCoupon('AGRO20');
    http.expectOne(environment.apiUrl + '/coupons/validate').flush(preview);
    const url = environment.apiUrl + '/coupons/agro20/redeem';
    component.finishOrder();
    http.expectNone(url);
    component.selectPaymentMethod(component.PaymentMethod.Pix);
    component.checkoutForm.patchValue({
      fullName: 'Pessoa Teste', cep: '01310100', cellPhone: '11988887777',
      address: 'Avenida Paulista', number: '100', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP',
    });
    component.finishOrder();
    component.finishOrder();
    const claim = http.expectOne({method:'POST',url});
    expect(claim.request.body).toEqual({code:'AGRO20'});
    expect(orders.getOrders()()).toHaveLength(0);
    if (status === 409) {
      claim.flush({success:false,error:{code:'COUPON_ALREADY_USED',message:'AGRO20 já usado.'}},
        {status, statusText:'Conflict'});
      expect(component.checkoutError).toContain('já usado');
      expect(orders.getOrders()()).toHaveLength(0);
      expect(cart.isEmpty()).toBe(false);
    } else {
      claim.flush(preview);
      expect(orders.getOrders()()).toHaveLength(1);
      expect(cart.isEmpty()).toBe(true);
    }
    expect(cart.coupon()).toBeNull();
    expect(component.submitting).toBe(false);
    http.verify();
  });

  it('calculates a future delivery window using business days', () => {
    const monday = new Date(2026, 8, 14, 12);

    expect(addBusinessDays(monday, 5).getDate()).toBe(21);
    expect(getDeliveryEstimate(monday)).toContain('21 de setembro de 2026');
    expect(getDeliveryEstimate(monday)).toContain('24 de setembro de 2026');
  });

  it('formats a 47 digit boleto line', () => {
    const line = formatDigitableLine('12345678901234567890123456789012345678901234567');

    expect(line.replace(/\D/g, '')).toHaveLength(47);
    expect(line).toContain('.');
  });

  it('generates new Pix and boleto payment codes automatically', () => {
    component.selectPaymentMethod(component.PaymentMethod.Pix);
    expect(component.pixCopyPasteCode).toContain('PIX-DEMONSTRACAO');

    component.selectPaymentMethod(component.PaymentMethod.Boleto);
    expect(component.boletoBarcodeValue).toHaveLength(44);
    expect(component.boletoDigitableLine.replace(/\D/g, '')).toHaveLength(47);
  });

  it('não deixa dados inválidos do cartão bloquearem a escolha do Pix', () => {
    component.selectPaymentMethod(component.PaymentMethod.CreditCard);
    component.checkoutForm.controls.cardNumber.setValue('123');
    expect(component.checkoutForm.controls.cardNumber.invalid).toBe(true);
    component.selectPaymentMethod(component.PaymentMethod.Pix);
    expect(component.checkoutForm.controls.cardNumber.disabled).toBe(true);
    expect(component.states).toContain('SP');
  });

  it('conclui o cartão demonstrativo sem chamar uma API externa e sem criar pedido vazio', () => {
    vi.spyOn(component.router, 'navigate').mockResolvedValue(true);
    const cart = TestBed.inject(Cart);
    const orders = TestBed.inject(OrderService);
    const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))
      .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    TestBed.inject(Auth).setApiSession(`header.${payload}.signature`, {
      id: 'checkout-user', name: 'Pessoa Teste', email: 'checkout@example.test', role: 'USER', avatarPreset: 'farmer',
    });
    fixture.detectChanges();
    cart.addCartItem(TestBed.inject(ProductService).getProducts()()[0]);
    const request = vi.spyOn(TestBed.inject(PaymentApiService), 'criarPedidoTeste');
    component.selectPaymentMethod(component.PaymentMethod.CreditCard);
    component.checkoutForm.patchValue({
      fullName: 'Pessoa Teste', cep: '01310100', cellPhone: '11988887777',
      address: 'Avenida Paulista', number: '100', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP',
      cardNumber: '4111111111111111', cardName: 'PESSOA TESTE', cardExpiration: '12/35', cardCvv: '123', cardCpf: '52998224725', installments: 2
    });
    expect(component.checkoutForm.valid).toBe(true);
    component.finishOrder();
    expect(request).not.toHaveBeenCalled();
    expect(orders.getOrders()()).toHaveLength(1);
    expect(cart.isEmpty()).toBe(true);
    component.finishOrder();
    expect(orders.getOrders()()).toHaveLength(1);
    expect(component.checkoutError).toContain('pelo menos um produto');
  });
});
