import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { vi } from 'vitest';

import { HttpExceptionFilter } from '../../common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ResponseInterceptor } from '../../common/interceptors/response.interceptor.js';

import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

const jwtPayload: JwtPayload = {
  sub: 'user-id-123',
  email: 'maria@agroagrega.com',
  role: 'USER',
};

const validOrder = {
  items: [{ productId: '665f1a2b3c4d5e6f7a8b9c0d', quantity: 2 }],
  shippingAddress: {
    fullName: 'Maria Silva',
    cep: '20000-000',
    address: 'Rua A',
    number: '10',
    neighborhood: 'Centro',
    city: 'Rio de Janeiro',
    state: 'rj',
  },
  paymentMethod: 'PIX',
};

const validShippingQuote = {
  productId: '665f1a2b3c4d5e6f7a8b9c0d',
  quantity: 2,
  destinationCep: '21060-903',
};

const shippingQuoteResult = {
  productId: validShippingQuote.productId,
  quantity: 2,
  destinationPostalCode: '21060903',
  destinationLabel: 'Rio de Janeiro – RJ',
  originPostalCode: '20211060',
  simulated: true,
  packageEstimated: true,
  options: [
    {
      id: 'economic',
      carrier: 'AgroAgrega',
      service: 'Entrega econômica',
      priceCents: 2187,
      deliveryDays: { min: 2, max: 4 },
    },
    {
      id: 'express',
      carrier: 'AgroAgrega',
      service: 'Entrega expressa',
      priceCents: 4190,
      deliveryDays: { min: 1, max: 2 },
    },
  ],
};

const createdOrder = {
  _id: 'order-id-123',
  userId: jwtPayload.sub,
  subtotalCents: 79980,
  discountCents: 7998,
  shippingCents: 2000,
  totalCents: 73982,
};

describe('OrdersController (HTTP)', () => {
  let app: INestApplication;

  const ordersService = {
    createOrder: vi.fn(),
    quoteShipping: vi.fn(),
    findMyOrders: vi.fn(),
    findMyOrderById: vi.fn(),
    cancelOrder: vi.fn(),
  };

  const jwtService = {
    verifyAsync: vi.fn(),
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [
        { provide: OrdersService, useValue: ordersService },
        { provide: JwtService, useValue: jwtService },
        JwtAuthGuard,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());

    await app.init();
  });

  beforeEach(() => {
    vi.clearAllMocks();

    jwtService.verifyAsync.mockResolvedValue(jwtPayload);
    ordersService.createOrder.mockResolvedValue(createdOrder);
    ordersService.quoteShipping.mockResolvedValue(shippingQuoteResult);
    ordersService.findMyOrders.mockResolvedValue([createdOrder]);
    ordersService.findMyOrderById.mockResolvedValue(createdOrder);
    ordersService.cancelOrder.mockResolvedValue({
      ...createdOrder,
      status: 'CANCELLED',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('permite cotação pública sem autenticação e normaliza o CEP', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/orders/shipping-quote')
      .send(validShippingQuote)
      .expect(201);

    expect(ordersService.quoteShipping).toHaveBeenCalledWith({
      productId: validShippingQuote.productId,
      quantity: 2,
      destinationCep: '21060903',
    });

    expect(jwtService.verifyAsync).not.toHaveBeenCalled();

    expect(response.body).toEqual({
      success: true,
      data: shippingQuoteResult,
    });
  });

  it.each([
    ['ObjectId inválido', { ...validShippingQuote, productId: 'agro-013' }],
    ['preço enviado pelo cliente', { ...validShippingQuote, priceCents: 1 }],
    [
      'CEP de origem enviado pelo cliente',
      { ...validShippingQuote, originCep: '20211060' },
    ],
  ])('rejeita cotação com %s', async (_description, payload) => {
    await request(app.getHttpServer())
      .post('/api/v1/orders/shipping-quote')
      .send(payload)
      .expect(400);

    expect(ordersService.quoteShipping).not.toHaveBeenCalled();
  });

  it('rejeita requisição sem token de autenticação', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send(validOrder)
      .expect(401);

    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    expect(ordersService.createOrder).not.toHaveBeenCalled();
  });

  it('rejeita token inválido ou expirado', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('Token inválido'));

    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', 'Bearer token-invalido')
      .send(validOrder)
      .expect(401);

    expect(ordersService.createOrder).not.toHaveBeenCalled();
  });

  it('cria pedido usando o usuário autenticado e dados normalizados', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', 'Bearer token-valido')
      .send(validOrder)
      .expect(201);

    expect(jwtService.verifyAsync).toHaveBeenCalledWith('token-valido');

    expect(ordersService.createOrder).toHaveBeenCalledWith(
      jwtPayload.sub,
      expect.objectContaining({
        items: [{ productId: '665f1a2b3c4d5e6f7a8b9c0d', quantity: 2 }],
        shippingAddress: expect.objectContaining({
          cep: '20000000',
          state: 'RJ',
        }),
        paymentMethod: 'PIX',
      }),
    );

    expect(response.body).toEqual({
      success: true,
      data: createdOrder,
    });
  });

  it('encaminha a opção expressa validada ao serviço de pedidos', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', 'Bearer token-valido')
      .send({ ...validOrder, shippingOption: 'express' })
      .expect(201);

    expect(ordersService.createOrder).toHaveBeenCalledWith(
      jwtPayload.sub,
      expect.objectContaining({ shippingOption: 'express' }),
    );
  });

  it.each([
    [
      'preço unitário adulterado',
      {
        ...validOrder,
        items: [{ ...validOrder.items[0], unitPriceCents: 1 }],
      },
    ],
    [
      'totais adulterados',
      {
        ...validOrder,
        subtotalCents: 1,
        discountCents: 0,
        shippingCents: 0,
        totalCents: 1,
      },
    ],
    [
      'identificador de outro usuário',
      {
        ...validOrder,
        userId: 'user-id-de-outra-pessoa',
      },
    ],
  ])('rejeita %s enviado pelo cliente', async (_description, payload) => {
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', 'Bearer token-valido')
      .send(payload)
      .expect(400);

    expect(ordersService.createOrder).not.toHaveBeenCalled();
  });

  it('rejeita listagem de pedidos sem autenticação', async () => {
    await request(app.getHttpServer()).get('/api/v1/orders').expect(401);

    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    expect(ordersService.findMyOrders).not.toHaveBeenCalled();
  });

  it('lista somente os pedidos vinculados ao usuário autenticado', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('Authorization', 'Bearer token-valido')
      .expect(200);

    expect(ordersService.findMyOrders).toHaveBeenCalledWith(jwtPayload.sub);
    expect(response.body).toEqual({
      success: true,
      data: [createdOrder],
    });
  });

  it('rejeita consulta individual sem autenticação', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/orders/665f1a2b3c4d5e6f7a8b9c0d')
      .expect(401);

    expect(ordersService.findMyOrderById).not.toHaveBeenCalled();
  });

  it('consulta pedido usando o ID e o usuário autenticado', async () => {
    const orderId = '665f1a2b3c4d5e6f7a8b9c0d';

    const response = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', 'Bearer token-valido')
      .expect(200);

    expect(ordersService.findMyOrderById).toHaveBeenCalledWith(
      jwtPayload.sub,
      orderId,
    );
    expect(response.body).toEqual({
      success: true,
      data: createdOrder,
    });
  });

  it('retorna 404 quando B tenta consultar pedido de A pela rota HTTP', async () => {
    const userBId = 'user-id-456';
    const orderId = '665f1a2b3c4d5e6f7a8b9c0d';

    jwtService.verifyAsync.mockResolvedValue({ ...jwtPayload, sub: userBId });
    ordersService.findMyOrderById.mockRejectedValue(
      new NotFoundException('Pedido não encontrado.'),
    );

    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', 'Bearer token-usuario-b')
      .expect(404);

    expect(ordersService.findMyOrderById).toHaveBeenCalledWith(
      userBId,
      orderId,
    );
  });
  it('rejeita ID inválido na consulta individual', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/orders/id-invalido')
      .set('Authorization', 'Bearer token-valido')
      .expect(400);

    expect(ordersService.findMyOrderById).not.toHaveBeenCalled();
  });

  it('rejeita cancelamento sem autenticação', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/orders/665f1a2b3c4d5e6f7a8b9c0d/cancel')
      .expect(401);

    expect(ordersService.cancelOrder).not.toHaveBeenCalled();
  });

  it('cancela pedido usando o ID e o usuário autenticado', async () => {
    const orderId = '665f1a2b3c4d5e6f7a8b9c0d';
    const cancelledOrder = {
      ...createdOrder,
      status: 'CANCELLED',
    };

    const response = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set('Authorization', 'Bearer token-valido')
      .expect(201);

    expect(ordersService.cancelOrder).toHaveBeenCalledWith(
      jwtPayload.sub,
      orderId,
    );
    expect(response.body).toEqual({
      success: true,
      data: cancelledOrder,
    });
  });

  it('retorna 404 quando B tenta cancelar pedido de A pela rota HTTP', async () => {
    const userBId = 'user-id-456';
    const orderId = '665f1a2b3c4d5e6f7a8b9c0d';

    jwtService.verifyAsync.mockResolvedValue({ ...jwtPayload, sub: userBId });
    ordersService.cancelOrder.mockRejectedValue(
      new NotFoundException('Pedido não encontrado.'),
    );

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set('Authorization', 'Bearer token-usuario-b')
      .expect(404);

    expect(ordersService.cancelOrder).toHaveBeenCalledWith(userBId, orderId);
  });
  it('rejeita ID inválido no cancelamento', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/orders/id-invalido/cancel')
      .set('Authorization', 'Bearer token-valido')
      .expect(400);

    expect(ordersService.cancelOrder).not.toHaveBeenCalled();
  });
});
