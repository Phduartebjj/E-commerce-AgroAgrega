import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { appConfig } from '../../../app.config';
import { environment } from '../../../../environments/environment';
import { productsItems } from '../../data/products';
import { ShippingQuote } from '../../../models/shipping';
import { ShippingService } from './shipping.service';

describe('ShippingService', () => {
  let service: ShippingService;
  let http: HttpTestingController;

  const product = {
    ...productsItems[0],
    id: '665f1a2b3c4d5e6f7a8b9c0d',
  };

  const apiUrl = `${environment.apiUrl.replace(/\/+$/, '')}/orders/shipping-quote`;

  const apiResponse = {
    success: true as const,
    data: {
      productId: product.id,
      quantity: 2,
      destinationPostalCode: '21060903',
      destinationLabel: 'Rio de Janeiro – RJ',
      originPostalCode: '20211060',
      simulated: true as const,
      packageEstimated: true,
      options: [
        {
          id: 'economic',
          carrier: 'AgroAgrega',
          service: 'Entrega econômica',
          priceCents: 1290,
          deliveryDays: { min: 3, max: 6 },
        },
        {
          id: 'express',
          carrier: 'AgroAgrega',
          service: 'Entrega expressa',
          priceCents: 2795,
          deliveryDays: { min: 2, max: 3 },
        },
      ],
    },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });

    service = TestBed.inject(ShippingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('soma as cotações de todos os produtos do carrinho', () => {
    const secondProduct = {
      ...product,
      id: '665f1a2b3c4d5e6f7a8b9c0e',
    };

    let result: ShippingQuote['options'] | undefined;

    service
      .quoteCart(
        [
          { product, quantity: 2 },
          { product: secondProduct, quantity: 1 },
        ],
        '21060-903',
      )
      .subscribe((options) => {
        result = options;
      });

    const requests = http.match(apiUrl);

    expect(requests).toHaveLength(2);

    expect(requests[0].request.body).toEqual({
      productId: product.id,
      quantity: 2,
      destinationCep: '21060903',
    });

    expect(requests[1].request.body).toEqual({
      productId: secondProduct.id,
      quantity: 1,
      destinationCep: '21060903',
    });

    requests[0].flush(apiResponse);

    requests[1].flush({
      success: true,
      data: {
        ...apiResponse.data,
        productId: secondProduct.id,
        quantity: 1,
        options: [
          {
            id: 'economic',
            carrier: 'AgroAgrega',
            service: 'Entrega econômica',
            priceCents: 2100,
            deliveryDays: { min: 4, max: 8 },
          },
          {
            id: 'express',
            carrier: 'AgroAgrega',
            service: 'Entrega expressa',
            priceCents: 3400,
            deliveryDays: { min: 1, max: 5 },
          },
        ],
      },
    });

    expect(result).toHaveLength(2);

    expect(result?.[0]).toMatchObject({
      id: 'economic',
      price: 33.9,
      deliveryDays: { min: 4, max: 8 },
    });

    expect(result?.[1]).toMatchObject({
      id: 'express',
      price: 61.95,
      deliveryDays: { min: 2, max: 5 },
    });
  });

  it('consulta a API e converte os preços de centavos para reais', () => {
    let result: ShippingQuote | undefined;

    service.quote(product, 2, '21060-903').subscribe((quote) => {
      result = quote;
    });

    const request = http.expectOne(apiUrl);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      productId: product.id,
      quantity: 2,
      destinationCep: '21060903',
    });

    request.flush(apiResponse);

    expect(result?.destinationLabel).toBe('Rio de Janeiro – RJ');
    expect(result?.quantity).toBe(2);
    expect(result?.options).toHaveLength(2);
    expect(result?.options[0].price).toBe(12.9);
    expect(result?.options[1].price).toBe(27.95);
  });

  it.each(['123', '00000000', ''])('rejeita CEP inválido: %s', (cep) => {
    let message = '';

    service.quote(product, 1, cep).subscribe({
      error: (error: Error) => (message = error.message),
    });

    expect(message).toContain('8 dígitos');
    http.expectNone(apiUrl);
  });

  it.each([0, -1, 1.5, 101])('rejeita quantidade inválida: %s', (quantity) => {
    let message = '';

    service.quote(product, quantity, '21060903').subscribe({
      error: (error: Error) => (message = error.message),
    });

    expect(message).toContain('1 a 100');
    http.expectNone(apiUrl);
  });

  it('rejeita IDs de produtos que não são ObjectIds', () => {
    let message = '';

    service.quote(productsItems[0], 1, '21060903').subscribe({
      error: (error: Error) => (message = error.message),
    });

    expect(message).toContain('identificador válido');
    http.expectNone(apiUrl);
  });

  it('informa quando o produto não existe na API', () => {
    let message = '';

    service.quote(product, 1, '21060903').subscribe({
      error: (error: Error) => (message = error.message),
    });

    http.expectOne(apiUrl).flush(
      {
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Produto não encontrado.',
          details: null,
        },
      },
      { status: 404, statusText: 'Not Found' },
    );

    expect(message).toContain('Produto não encontrado');
  });

  it('informa falha de conexão', () => {
    let message = '';

    service.quote(product, 1, '21060903').subscribe({
      error: (error: Error) => (message = error.message),
    });

    http.expectOne(apiUrl).error(new ProgressEvent('error'));

    expect(message).toContain('Verifique sua conexão');
  });
});
