import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { vi } from 'vitest';

import { HttpExceptionFilter } from '../../common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ResponseInterceptor } from '../../common/interceptors/response.interceptor.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PaymentWebhookService } from './payment-webhook.service.js';

const orderId = '665f1a2b3c4d5e6f7a8b9c0d';
const userBId = '665f1a2b3c4d5e6f7a8b9c99';

describe('PaymentsController (HTTP)', () => {
  let app: INestApplication;

  const createPayment = vi.fn();
  const jwtService = { verifyAsync: vi.fn() };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [
        { provide: PaymentsService, useValue: { createPayment } },
        { provide: PaymentWebhookService, useValue: { handle: vi.fn() } },
        { provide: ConfigService, useValue: { get: vi.fn() } },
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
    jwtService.verifyAsync.mockResolvedValue({
      sub: userBId,
      email: 'usuario-b@example.test',
      role: 'USER',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('retorna 404 quando B tenta criar pagamento para pedido de A', async () => {
    createPayment.mockRejectedValue(
      new NotFoundException('Pedido não encontrado.'),
    );

    await request(app.getHttpServer())
      .post(`/api/v1/payments/${orderId}`)
      .set('Authorization', 'Bearer token-usuario-b')
      .expect(404);

    expect(createPayment).toHaveBeenCalledWith(orderId, userBId);
  });
});
