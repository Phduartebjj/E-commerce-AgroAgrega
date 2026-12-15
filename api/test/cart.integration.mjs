// Run after npm run build with CART_TEST_MONGODB_URI pointing to a local test server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from '../dist/common/filters/http-exception.filter.js';
import { CepLookupService } from '../dist/common/services/cep-lookup.service.js';
import { OrdersService } from '../dist/modules/orders/orders.service.js';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import request from 'supertest';
import { migrateCartIds } from '../scripts/migrate-cart-ids.mjs';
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
  const carts = db.collection('carts');
  const owner = new Types.ObjectId(buyer);
  const stored = await carts.findOne({ userId: owner });
  assert.ok(stored.items[0].productId.equals(insertedId));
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
    membersOnly: false,
  });
  const legacy = id();
  const legacyUser = new Types.ObjectId(legacy);
  const legacyCart = {
    userId: legacy,
    items: [line, { productId: other.insertedId, quantity: 3 }],
  };
  await carts.insertOne(legacyCart);
  const duplicate = await carts.insertOne({ userId: legacyUser, items: [] });
  await assert.rejects(migrateCartIds(db), /duplicados/);
  assert.ok(await carts.findOne({ userId: legacy }));
  await carts.deleteOne({ _id: duplicate.insertedId });
  assert.deepEqual(await migrateCartIds(db), { carts: 1, coupons: 1 });
  assert.deepEqual(await migrateCartIds(db), { carts: 0, coupons: 0 });
  const migrated = await carts.findOne({ userId: legacyUser });
  assert.ok(migrated._id.equals(legacyCart._id));
  assert.ok(migrated.items[0].productId.equals(insertedId));
  assert.ok(migrated.items[1].productId.equals(other.insertedId));
  assert.equal((await read(token(legacy))).subtotalCents, 2900);
  assert.equal(
    await carts.countDocuments({ userId: { $in: [buyer, owner] } }),
    1,
  );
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
  await db.collection('coupons').insertOne({
    code: 'PUBLIC10',
    active: true,
    discountPercent: 10,
    membersOnly: false,
  });
  const preview = await api
    .post(validateUrl)
    .auth(token(legacy), { type: 'bearer' })
    .send({ code: 'PUBLIC10' })
    .expect(200);
  assert.equal(preview.body.data.discountCents, 290);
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
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
  })
    .format(new Date())
    .replaceAll('-', '');
  const dailyCode = 'AGRO20-' + today;
  const redeem = (jwt, code) =>
    api
      .post('/api/v1/coupons/agro20/redeem')
      .auth(jwt, { type: 'bearer' })
      .send({ code });
  await api
    .post('/api/v1/coupons/agro20/redeem')
    .send({ code: 'AGRO20' })
    .expect(401);
  await validate().send({ code: dailyCode }).expect(200);
  const claims = await Promise.all([
    redeem(first, ' agro20 '),
    redeem(second, dailyCode),
  ]);
  assert.deepEqual(
    claims.map((r) => r.status).sort((a, b) => a - b),
    [200, 409],
  );
  assert.equal(
    claims.find((r) => r.status === 409).body.error.code,
    'COUPON_ALREADY_USED',
  );
  await activate().expect(200);
  await validate().send({ code: 'AGRO20' }).expect(409);
  await validate().send({ code: dailyCode }).expect(409);
  await validate().send({ code: 'PUBLIC10' }).expect(200);

  await db
    .collection('users')
    .insertOne({
      _id: legacyUser,
      email: 'second@example.test',
      agroPlus: { active: true },
    });
  const another = () =>
    api
      .post(validateUrl)
      .auth(token(legacy), { type: 'bearer' })
      .send({ code: 'AGRO20' });
  await another().expect(200);
  await db
    .collection('orders')
    .insertOne({ userId: legacyUser, couponCode: 'AGRO20-20240101' });
  await another().expect(409);
  if ((await db.db.command({ hello: 1 })).setName) {
    await t.test(
      'AGRO20 rolls back on order failure and commits once across concurrent orders',
      async () => {
        const customer = new Types.ObjectId();
        await db.collection('users').insertOne({
          _id: customer,
          email: 'checkout@example.test',
          agroPlus: { active: true },
        });
        const product = {
          priceCents: 1000,
          title: 'Teste',
          active: true,
          stock: 10,
          images: ['test.webp'],
          sellerId: new Types.ObjectId(),
          category: 'Insumos',
          originCep: '20211060',
        };
        const { insertedIds } = await products.insertMany([
          { ...product },
          { ...product },
        ]);
        const orders = app.get(OrdersService);
        app.get(CepLookupService).findByCep = async (cep) => ({
          cep,
          city: 'Rio de Janeiro',
          state: 'RJ',
        });
        const create = (index, couponCode, fullName = 'Cliente Teste') =>
          orders.createOrder(customer.toString(), {
            couponCode,
            paymentMethod: 'BOLETO',
            items: [{ productId: insertedIds[index].toString(), quantity: 1 }],
            shippingAddress: {
              fullName,
              cep: '20211060',
              address: 'Rua A',
              number: '1',
              neighborhood: 'Centro',
              city: 'Rio de Janeiro',
              state: 'RJ',
            },
          });
        // Fail order validation after the claim and inventory updates.
        await assert.rejects(create(0, 'AGRO20', ''), /fullName/);
        assert.equal(
          (await db.collection('users').findOne({ _id: customer }))
            .agro20UsedAt,
          undefined,
        );
        assert.equal(
          (await products.findOne({ _id: insertedIds[0] })).stock,
          10,
        );
        const outcomes = await Promise.allSettled([
          create(0, 'AGRO20'),
          create(1, dailyCode),
        ]);
        assert.equal(
          outcomes.filter((r) => r.status === 'fulfilled').length,
          1,
        );
        assert.equal(
          outcomes.find((r) => r.status === 'rejected').reason.response.code,
          'COUPON_ALREADY_USED',
        );
        assert.equal(
          await db
            .collection('orders')
            .countDocuments({ userId: customer, couponCode: 'AGRO20' }),
          1,
        );
      },
    );
  }
  await put([]).expect(200);
  assert.deepEqual((await read(second)).items, []);
});
