import {
  BadRequestException,
  Body,
  Controller,
  Get,
  INestApplication,
  NotFoundException,
  Post,
  UsePipes,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { z } from 'zod';
import { HttpExceptionFilter } from './filters/http-exception.filter.js';
import { ResponseInterceptor } from './interceptors/response.interceptor.js';
import { ZodValidationPipe } from './pipes/zod-validation.pipe.js';

const productSchema = z.object({
  name: z.string().min(2),
  priceCents: z.number().int().positive(),
});

@Controller('demo')
class DemoController {
  @Post()
  @UsePipes(new ZodValidationPipe(productSchema))
  create(@Body() body: z.infer<typeof productSchema>) {
    return body;
  }

  @Get('missing')
  missing() {
    throw new NotFoundException('Produto não encontrado');
  }

  @Get('custom')
  custom() {
    throw new BadRequestException({
      code: 'COUPON_EXPIRED',
      message: 'Cupom vencido',
    });
  }

  @Get('crash')
  crash() {
    throw new Error('segredo interno');
  }
}

describe('Camada comum (pipe, filtro e interceptor)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [DemoController],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('embrulha a resposta de sucesso em { success, data }', async () => {
    const res = await request(app.getHttpServer())
      .post('/demo')
      .send({ name: 'Milho', priceCents: 1500 })
      .expect(201);
    expect(res.body).toEqual({
      success: true,
      data: { name: 'Milho', priceCents: 1500 },
    });
  });

  it('devolve 400 VALIDATION_ERROR com cada campo inválido', async () => {
    const res = await request(app.getHttpServer())
      .post('/demo')
      .send({ name: 'M', priceCents: -1 })
      .expect(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(
      res.body.error.details.map((d: { field: string }) => d.field),
    ).toEqual(['name', 'priceCents']);
  });

  it('usa o código padrão do status HTTP', async () => {
    const res = await request(app.getHttpServer())
      .get('/demo/missing')
      .expect(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Produto não encontrado',
        details: null,
      },
    });
  });

  it('aceita um código de erro próprio do módulo', async () => {
    const res = await request(app.getHttpServer())
      .get('/demo/custom')
      .expect(400);
    expect(res.body.error.code).toBe('COUPON_EXPIRED');
  });

  it('esconde o detalhe de erro inesperado', async () => {
    const res = await request(app.getHttpServer())
      .get('/demo/crash')
      .expect(500);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('segredo interno');
  });
});
