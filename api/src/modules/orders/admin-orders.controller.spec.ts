import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import request from 'supertest';
import { vi } from 'vitest';

import { HttpExceptionFilter } from '../../common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { ResponseInterceptor } from '../../common/interceptors/response.interceptor.js';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface.js';

import { AdminOrdersController } from './admin-orders.controller.js';
import { OrdersService } from './orders.service.js';

const userPayload: JwtPayload = {
  sub: 'user-id-123',
  email: 'maria@agroagrega.com',
  role: 'USER',
};

const adminOrdersResult = {
  items: [
    {
      _id: 'order-id-123',
      status: 'CONFIRMED',
      totalCents: 73982,
    },
  ],
  total: 21,
  page: 2,
  limit: 10,
};

describe('AdminOrdersController (HTTP)', () => {
  let app: INestApplication;

  const ordersService = {
    findAllAdminOrders: vi.fn(),
  };

  const jwtService = {
    verifyAsync: vi.fn(),
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      controllers: [AdminOrdersController],
      providers: [
        { provide: OrdersService, useValue: ordersService },
        { provide: JwtService, useValue: jwtService },
        { provide: Reflector, useValue: new Reflector() },
        JwtAuthGuard,
        RolesGuard,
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
    jwtService.verifyAsync.mockResolvedValue(userPayload);
    ordersService.findAllAdminOrders.mockResolvedValue(adminOrdersResult);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejeita acesso sem autenticação', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/orders')
      .expect(401);

    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    expect(ordersService.findAllAdminOrders).not.toHaveBeenCalled();
  });

  it('rejeita usuário autenticado sem papel ADMIN', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/orders')
      .set('Authorization', 'Bearer token-valido')
      .expect(403);

    expect(jwtService.verifyAsync).toHaveBeenCalledWith('token-valido');
    expect(ordersService.findAllAdminOrders).not.toHaveBeenCalled();
  });

  it('permite que ADMIN consulte pedidos com paginação e filtro', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      ...userPayload,
      role: 'ADMIN',
    });

    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/orders?page=2&limit=10&status=CONFIRMED')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(jwtService.verifyAsync).toHaveBeenCalledWith('token-admin');
    expect(ordersService.findAllAdminOrders).toHaveBeenCalledWith({
      page: 2,
      limit: 10,
      status: 'CONFIRMED',
    });

    expect(response.body).toEqual({
      success: true,
      data: adminOrdersResult,
    });
  });

  it('rejeita status inválido antes de consultar o serviço', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      ...userPayload,
      role: 'ADMIN',
    });

    await request(app.getHttpServer())
      .get('/api/v1/admin/orders?status=PROCESSING')
      .set('Authorization', 'Bearer token-admin')
      .expect(400);

    expect(ordersService.findAllAdminOrders).not.toHaveBeenCalled();
  });

  it('rejeita limite acima do máximo permitido', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      ...userPayload,
      role: 'ADMIN',
    });

    await request(app.getHttpServer())
      .get('/api/v1/admin/orders?limit=101')
      .set('Authorization', 'Bearer token-admin')
      .expect(400);

    expect(ordersService.findAllAdminOrders).not.toHaveBeenCalled();
  });
});
