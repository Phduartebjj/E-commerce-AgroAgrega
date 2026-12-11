import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { products as sourceProducts } from '../src/data/products.mjs';
import { createApp } from '../src/server.mjs';
import { getDatabase } from '../src/config/db.mjs';
import {
  createInMemoryProductsRepository,
  createProductsRepository,
} from '../src/repositories/products.repository.mjs';

let server;
let baseUrl;
const repository = createInMemoryProductsRepository(sourceProducts);

before(async () => {
  server = createServer(createApp(repository));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/products`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

async function getProducts(query = '') {
  const response = await fetch(`${baseUrl}${query ? `?${query}` : ''}`);
  return { response, body: await response.json() };
}

test('combina categoria, marcas múltiplas, faixa de preço e avaliação mínima', async () => {
  const { response, body } = await getProducts(
    'category=Insumos&brand=Biomatrix&brand=MultiGr%C3%A3o&minPrice=100&maxPrice=300&minRating=4.5',
  );

  assert.equal(response.status, 200);
  assert.ok(body.items.length > 0);
  assert.ok(body.items.every((product) =>
    product.category === 'Insumos' &&
    ['Biomatrix', 'MultiGrão'].includes(product.brand) &&
    product.price >= 100 &&
    product.price <= 300 &&
    product.rating >= 4.5,
  ));
});

test('aceita múltiplas marcas separadas por vírgula', async () => {
  const { response, body } = await getProducts('brand=Biomatrix%2CAgroSense&limit=100');

  assert.equal(response.status, 200);
  assert.ok(body.items.length > 0);
  assert.ok(body.items.every((product) => ['Biomatrix', 'AgroSense'].includes(product.brand)));
});

test('normaliza acentos e caixa na busca do catálogo', async () => {
  const { response, body } = await getProducts('search=irrigacao');

  assert.equal(response.status, 200);
  assert.ok(body.items.some((product) => product.category === 'Irrigação'));
});

test('filtra ofertas diárias e desconto mínimo', async () => {
  const { response, body } = await getProducts('offers=true&minDiscount=20&limit=100');

  assert.equal(response.status, 200);
  assert.ok(body.items.length > 0);
  assert.ok(body.items.every(
    (product) => product.flashOffer === true && product.flashOfferDiscount >= 20,
  ));
});

test('as abas de ofertas retornam ofertas populares e encerrando hoje', async () => {
  const popular = await getProducts('offerTab=popular&limit=100');
  const ending = await getProducts('offerTab=ending&limit=100');
  const date = new Date();
  const todayKey = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

  assert.ok(popular.body.items.length > 0);
  assert.ok(ending.body.items.length > 0);
  assert.ok(popular.body.items.every((product) => product.flashOffer === true));
  assert.ok(ending.body.items.every((product) => product.flashOfferDate === todayKey));
});

test('ordena por preço crescente, preço decrescente e avaliação', async () => {
  const sales = await getProducts('sort=mais_vendidos&limit=100');
  const ascending = await getProducts('sort=menor_preco&limit=100');
  const descending = await getProducts('sort=maior_preco&limit=100');
  const rating = await getProducts('sort=melhor_avaliados&limit=100');

  assert.deepEqual(
    sales.body.items.map((product) => product.weeklySales),
    [...sales.body.items.map((product) => product.weeklySales)].sort((a, b) => b - a),
  );
  assert.deepEqual(
    ascending.body.items.map((product) => product.price),
    [...ascending.body.items.map((product) => product.price)].sort((a, b) => a - b),
  );
  assert.deepEqual(
    descending.body.items.map((product) => product.price),
    [...descending.body.items.map((product) => product.price)].sort((a, b) => b - a),
  );
  assert.equal(rating.body.items[0].rating, Math.max(...rating.body.items.map((item) => item.rating)));
});

test('retorna metadados e itens da página solicitada', async () => {
  const firstPage = await getProducts('page=1&limit=5');
  const secondPage = await getProducts('page=2&limit=5');

  assert.equal(firstPage.response.status, 200);
  assert.equal(firstPage.body.pagination.total, 52);
  assert.equal(firstPage.body.pagination.totalPages, 11);
  assert.equal(secondPage.body.pagination.page, 2);
  assert.equal(secondPage.body.items.length, 5);
  assert.notEqual(firstPage.body.items[0].id, secondPage.body.items[0].id);
});

test('aceita offset explícito sem alterar a paginação convencional', async () => {
  const firstPage = await getProducts('page=1&limit=13');
  const secondPage = await getProducts('page=2&limit=12&offset=13');
  const allProducts = await getProducts('limit=100');

  assert.equal(firstPage.body.items.length, 13);
  assert.equal(secondPage.body.items.length, 12);
  assert.equal(secondPage.body.items[0].id, allProducts.body.items[13].id);
});

test('valida parâmetros numéricos e limita o tamanho máximo de página', async () => {
  const invalid = await getProducts('minRating=NaN');
  const capped = await getProducts('limit=500');

  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.body.error.code, 'INVALID_QUERY');
  assert.equal(capped.body.pagination.limit, 100);
});

test('rejeita preços mínimos e máximos negativos', async () => {
  const negativeMinPrice = await getProducts('minPrice=-10');
  const negativeMaxPrice = await getProducts('maxPrice=-5');

  assert.equal(negativeMinPrice.response.status, 400);
  assert.equal(negativeMinPrice.body.error.code, 'INVALID_QUERY');
  assert.equal(negativeMinPrice.body.error.message, 'minPrice não pode ser negativo.');
  assert.equal(negativeMaxPrice.response.status, 400);
  assert.equal(negativeMaxPrice.body.error.code, 'INVALID_QUERY');
  assert.equal(negativeMaxPrice.body.error.message, 'maxPrice não pode ser negativo.');
});

test('retorna detalhes completos do produto e erro padronizado para ID inexistente', async () => {
  const product = await fetch(`${baseUrl}/1dsoifjasdf-1234-5678-90ab-cdefghijklmn`);
  const productBody = await product.json();
  const missing = await fetch(`${baseUrl}/produto-inexistente`);
  const missingBody = await missing.json();

  assert.equal(product.status, 200);
  assert.equal(productBody.id, '1dsoifjasdf-1234-5678-90ab-cdefghijklmn');
  assert.ok(Array.isArray(productBody.images));
  assert.ok(Array.isArray(productBody.reviews));
  assert.equal(missing.status, 404);
  assert.equal(missingBody.error.code, 'PRODUCT_NOT_FOUND');
});

test('aguarda um repositório assíncrono e não serializa o _id do MongoDB', async () => {
  const product = { ...sourceProducts[0], _id: 'mongo-object-id' };
  const asynchronousRepository = {
    async findAll() {
      await Promise.resolve();
      return [product];
    },
    async findById(id) {
      await Promise.resolve();
      return id === product.id ? product : undefined;
    },
  };
  const isolatedServer = createServer(createApp(asynchronousRepository));
  await new Promise((resolve, reject) => {
    isolatedServer.once('error', reject);
    isolatedServer.listen(0, '127.0.0.1', resolve);
  });

  try {
    const response = await fetch(
      `http://127.0.0.1:${isolatedServer.address().port}/api/v1/products/${product.id}`,
    );
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.id, product.id);
    assert.equal(Object.hasOwn(body, '_id'), false);
  } finally {
    await new Promise((resolve, reject) =>
      isolatedServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('semeia a collection vazia uma vez e remove _id nos produtos lidos', async () => {
  const product = sourceProducts[0];
  let documents = [];
  const collection = {
    async createIndex(keys, options) {
      assert.deepEqual(keys, { id: 1 });
      assert.deepEqual(options, { unique: true });
    },
    async countDocuments() {
      return documents.length;
    },
    async insertMany(insertedDocuments) {
      documents = insertedDocuments.map((item) => ({ ...item, _id: 'mongo-object-id' }));
      return { insertedCount: insertedDocuments.length };
    },
    find(filter, options) {
      assert.deepEqual(filter, {});
      assert.deepEqual(options, { projection: { _id: 0 } });
      return { toArray: async () => documents };
    },
    async findOne(filter, options) {
      assert.deepEqual(options, { projection: { _id: 0 } });
      return documents.find((item) => item.id === filter.id) ?? null;
    },
  };
  const repository = createProductsRepository({ collection: () => collection });

  assert.equal(await repository.seedIfEmpty([product]), 1);
  assert.equal(await repository.seedIfEmpty([product]), 0);
  assert.equal(documents.length, 1);

  const storedProduct = await repository.findById(product.id);
  assert.equal(storedProduct.id, product.id);
  assert.equal(Object.hasOwn(storedProduct, '_id'), false);
  assert.equal((await repository.findAll()).length, 1);
});

test('informa claramente quando MONGODB_URI não está configurada', () => {
  const originalUri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;

  try {
    assert.throws(() => getDatabase(), /MONGODB_URI não está definida/);
  } finally {
    if (originalUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalUri;
    }
  }
});
