import { Controller, Get, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import helmet from 'helmet';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HttpExceptionFilter } from './filters/http-exception.filter.js';

@Controller('test')
class FakeController {
  @Get()
  ping() {
    return { ok: true };
  }

  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  @Get('strict')
  strict() {
    return { ok: true };
  }
}

describe('segurança da API (helmet + throttler)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 3 }])],
      controllers: [FakeController],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(helmet());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('envia os cabeçalhos de segurança do helmet', async () => {
    const res = await request(app.getHttpServer()).get('/test');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('Devolve 429 no formato padrão depois de 3 chamadas', async () => {
    for (let i = 0; i < 3; i++) {
      const res = await request(app.getHttpServer()).get('/test');
      expect(res.status).toBe(200);
    }
    const res = await request(app.getHttpServer()).get('/test');
    expect(res.status).toBe(429);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
  it('@Throttle aplica limite próprio de 2 chamadas na rota', async () => {
    for (let i = 0; i < 2; i++) {
      const res = await request(app.getHttpServer()).get('/test/strict');
      expect(res.status).toBe(200);
    }
    const res = await request(app.getHttpServer()).get('/test/strict');
    expect(res.status).toBe(429);
  });
});
