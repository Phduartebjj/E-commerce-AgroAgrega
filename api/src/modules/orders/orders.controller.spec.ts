import { Test } from '@nestjs/testing';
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
  });

  afterAll(async () => {
    await app.close();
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
});
