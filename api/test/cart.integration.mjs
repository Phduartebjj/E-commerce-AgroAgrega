// Run after npm run build with CART_TEST_MONGODB_URI pointing to a local test server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from '../dist/common/filters/http-exception.filter.js';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import request from 'supertest';
import { ResponseInterceptor } from '../dist/common/interceptors/response.interceptor.js';

await test('cart persists across sessions and reads current catalog prices', async (t) => {
  const uri = new URL(process.env.CART_TEST_MONGODB_URI);
  assert.ok(['localhost', '127.0.0.1'].includes(uri.hostname));
  const dbName = 'cart_test_' + randomUUID();
  uri.pathname = '/' + dbName;
  process.env.MONGODB_URI = uri.toString();
  process.env.JWT_SECRET = randomUUID();
  process.env.FRONTEND_URL = 'http://localhost:4200';
  const { AppModule } = await import('../dist/app.module.js');
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  const db = app.get(getConnectionToken());
  t.after(async () => {
    try {
      if (db.name === dbName) await db.dropDatabase();
    } finally {
      await app.close();
    }
  });
  assert.equal(db.name, dbName);
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
  await app.init();

  const api = request(app.getHttpServer());
  const url = '/api/v1/cart';
  const id = () => new Types.ObjectId().toString();
  const buyer = id();
  const token = (sub) => app.get(JwtService).sign({ sub, jti: id() });
  const first = token(buyer);
  const second = token(buyer);
  const read = async (jwt) =>
    (await api.get(url).auth(jwt, { type: 'bearer' }).expect(200)).body.data;
  const put = (items) =>
    api.put(url).auth(first, { type: 'bearer' }).send({ items });
  const merge = (items) =>
    api
      .post(url + '/merge')
      .auth(first, { type: 'bearer' })
      .send({ items });
  const products = db.collection('products');
  const { insertedId } = await products.insertOne({
    active: true,
    priceCents: 1250,
  });
  const other = await products.insertOne({ active: true, priceCents: 300 });
  const line = { productId: insertedId.toString(), quantity: 2 };
  await api.get(url).expect(401);
  await api.put(url).send({ items: [] }).expect(401);
  await api
    .post(url + '/merge')
    .send({ items: [] })
    .expect(401);
  assert.deepEqual((await read(first)).items, []);
  await put([line]).expect(200);
  await put([{ ...line, priceCents: 1 }]).expect(400);
  await put([{ ...line, quantity: 0 }]).expect(400);
  await put([{ ...line, productId: id() }]).expect(404);
  assert.equal((await read(second)).subtotalCents, 2500);
  assert.deepEqual((await read(token(id()))).items, []);
  await merge([
    line,
    { productId: other.insertedId.toString(), quantity: 1 },
  ]).expect(200);
  await products.updateOne({ _id: insertedId }, { $set: { priceCents: 1000 } });
  const cart = await read(second);
  assert.equal(cart.subtotalCents, 4300);
  assert.deepEqual(
    cart.items.map((i) => i.quantity),
    [4, 1],
  );
  await Promise.all([merge([line]).expect(200), merge([line]).expect(200)]);
  assert.equal((await read(second)).items[0].quantity, 8);
  await merge([{ ...line, quantity: 99 }]).expect(200);
  assert.equal((await read(second)).items[0].quantity, 99);
  await db.collection('users').insertOne({ _id: new Types.ObjectId(buyer) });
  await db.collection('coupons').insertOne({
    code: 'AGRO20',
    active: true,
    discountPercent: 20,
    membersOnly: true,
  });
  const validateUrl = '/api/v1/coupons/validate';
  const activateUrl = '/api/v1/users/me/agro-plus';
  const spec = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().addBearerAuth().build(),
  );
  for (const path of [validateUrl, activateUrl]) {
    assert.ok(spec.paths[path].post.security[0].bearer);
    assert.ok(spec.paths[path].post.responses[200]);
  }
  const validate = () => api.post(validateUrl).auth(first, { type: 'bearer' });
  const activate = () => api.post(activateUrl).auth(second, { type: 'bearer' });
  await api.post(validateUrl).expect(401);
  await api.post(activateUrl).expect(401);
  await validate().send({ code: 'AGRO20', subtotalCents: 1 }).expect(400);
  const denied = await validate().send({ code: 'AGRO20' }).expect(403);
  assert.equal(denied.body.error.code, 'COUPON_MEMBERS_ONLY');
  const missing = await validate()
    .send({ code: 'AGRO20-20200101' })
    .expect(404);
  assert.equal(missing.body.error.code, 'COUPON_NOT_FOUND');
  const membership = (await activate().expect(200)).body.data;
  assert.ok(membership.active && membership.activatedAt);
  assert.deepEqual((await activate().expect(200)).body.data, membership);
  const result = await validate().send({ code: ' agro20 ' }).expect(200);
  assert.deepEqual(result.body.data, {
    code: 'AGRO20',
    discountPercent: 20,
    discountCents: 19860,
  });
  await put([]).expect(200);
  assert.deepEqual((await read(second)).items, []);
});
