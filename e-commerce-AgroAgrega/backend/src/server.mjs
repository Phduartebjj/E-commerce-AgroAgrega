import express from 'express';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { products as sourceProducts } from './data/products.mjs';
import { getDatabase } from './config/db.mjs';
import { createInMemoryProductsRepository, createProductsRepository } from './repositories/products.repository.mjs';

const API_PREFIX = '/api/v1';
const MAX_LIMIT = 100;
const PRODUCT_CATEGORIES = [
  'Agricultura de Precisão',
  'Irrigação',
  'Pecuária',
  'Ferramentas',
  'Insumos',
];
const SORT_OPTIONS = ['mais_vendidos', 'melhor_avaliados', 'menor_preco', 'maior_preco'];
const OFFER_TABS = ['all', 'popular', 'ending'];

export function applyDailyFlashOffers(products, date = new Date(), offerCount = 12) {
  const normalizedProducts = products.map((product) => ({
    ...product,
    flashOffer: false,
    flashOfferDiscount: undefined,
    flashOfferDate: undefined,
  }));
  const eligibleProducts = normalizedProducts
    .filter((product) => product.originalPrice === undefined)
    .sort((first, second) => stableProductHash(first.id) - stableProductHash(second.id));

  if (eligibleProducts.length === 0 || offerCount <= 0) return normalizedProducts;

  const safeOfferCount = Math.min(Math.trunc(offerCount), eligibleProducts.length);
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  const startIndex = (dayNumber * safeOfferCount) % eligibleProducts.length;
  const discountOptions = [12, 15, 18, 20, 22, 25, 28, 30];
  const dateKey = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
  const dailyOffers = new Map();

  for (let index = 0; index < safeOfferCount; index += 1) {
    const product = eligibleProducts[(startIndex + index) % eligibleProducts.length];
    const discount = discountOptions[(dayNumber + index) % discountOptions.length];
    dailyOffers.set(product.id, {
      ...product,
      originalPrice: product.price,
      price: Number((product.price * (1 - discount / 100)).toFixed(2)),
      flashOffer: true,
      flashOfferDiscount: discount,
      flashOfferDate: dateKey,
    });
  }

  return normalizedProducts.map((product) => dailyOffers.get(product.id) ?? product);
}

export function createApp(productsProvider = sourceProducts) {
  const app = express();
  const repository = Array.isArray(productsProvider)
    ? createInMemoryProductsRepository(productsProvider)
    : productsProvider;

  if (
    !repository ||
    typeof repository.findAll !== 'function' ||
    typeof repository.findById !== 'function'
  ) {
    throw new TypeError('createApp espera uma lista de produtos ou um repositório válido.');
  }

  app.use((request, response, next) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (request.method === 'OPTIONS') return response.sendStatus(204);
    next();
  });

  app.get(`${API_PREFIX}/products`, async (request, response) => {
    const query = request.query;
    const category = readSingleValue(query.category, 'category', response);
    if (category === INVALID) return;
    if (category && category !== 'Todos' && !PRODUCT_CATEGORIES.includes(category)) {
      return invalidQuery(response, `Categoria inválida: ${category}.`);
    }

    const search = readSingleValue(query.search, 'search', response);
    if (search === INVALID) return;
    const brands = readBrands(query.brand);
    const minPrice = readNumber(query.minPrice, 'minPrice', response);
    if (minPrice === INVALID) return;
    const maxPrice = readNumber(query.maxPrice, 'maxPrice', response);
    if (maxPrice === INVALID) return;
    const minRating = readNumber(query.minRating, 'minRating', response);
    if (minRating === INVALID) return;
    const minDiscount = readNumber(query.minDiscount, 'minDiscount', response);
    if (minDiscount === INVALID) return;
    if (minPrice !== undefined && minPrice < 0) {
      return invalidQuery(response, 'minPrice não pode ser negativo.');
    }
    if (maxPrice !== undefined && maxPrice < 0) {
      return invalidQuery(response, 'maxPrice não pode ser negativo.');
    }
    if (minRating !== undefined && (minRating < 0 || minRating > 5)) {
      return invalidQuery(response, 'minRating deve estar entre 0 e 5.');
    }
    if (minDiscount !== undefined && (minDiscount < 0 || minDiscount > 100)) {
      return invalidQuery(response, 'minDiscount deve estar entre 0 e 100.');
    }
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      return invalidQuery(response, 'minPrice não pode ser maior que maxPrice.');
    }

    const offers = readBoolean(query.offers, 'offers', response);
    if (offers === INVALID) return;
    const sort = query.sort ?? 'mais_vendidos';
    if (typeof sort !== 'string' || !SORT_OPTIONS.includes(sort)) {
      return invalidQuery(response, 'Ordenação inválida.');
    }
    const offerTab = query.offerTab ?? 'all';
    if (typeof offerTab !== 'string' || !OFFER_TABS.includes(offerTab)) {
      return invalidQuery(response, 'Aba de ofertas inválida.');
    }
    const page = readInteger(query.page, 'page', 1, response, 1);
    if (page === INVALID) return;
    const requestedLimit = readInteger(query.limit, 'limit', 1, response, 12);
    if (requestedLimit === INVALID) return;
    const limit = Math.min(requestedLimit, MAX_LIMIT);
    const requestedOffset = readInteger(query.offset, 'offset', 0, response);
    if (requestedOffset === INVALID) return;
    const offset = requestedOffset ?? (page - 1) * limit;

    const baseProducts = (await repository.findAll()).map(withoutMongoId);
    let filtered = applyDailyFlashOffers(baseProducts, new Date());
    if (category && category !== 'Todos') {
      filtered = filtered.filter((product) => product.category === category);
    }
    if (search?.trim()) {
      const normalizedSearch = normalizeText(search.trim());
      filtered = filtered.filter((product) =>
        normalizeText(
          `${product.title} ${product.category} ${product.description} ${product.brand ?? ''}`,
        ).includes(normalizedSearch),
      );
    }
    if (brands.length) filtered = filtered.filter((product) => brands.includes(product.brand));
    if (minPrice !== undefined) filtered = filtered.filter((product) => product.price >= minPrice);
    if (maxPrice !== undefined) filtered = filtered.filter((product) => product.price <= maxPrice);
    if (minRating !== undefined) filtered = filtered.filter((product) => product.rating >= minRating);
    if (offers === true) filtered = filtered.filter((product) => product.flashOffer === true);
    if (offerTab === 'popular') {
      filtered = filtered.filter((product) => product.flashOffer === true);
    }
    if (offerTab === 'ending') {
      const today = new Date();
      const todayKey = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, '0'),
        String(today.getDate()).padStart(2, '0'),
      ].join('-');
      filtered = filtered.filter(
        (product) => product.flashOffer === true && product.flashOfferDate === todayKey,
      );
    }
    if (minDiscount !== undefined) {
      filtered = filtered.filter((product) => (product.flashOfferDiscount ?? 0) >= minDiscount);
    }

    filtered.sort((first, second) => compareProducts(first, second, sort));
    const total = filtered.length;
    const facets = createFacets(baseProducts);

    return response.json({
      items: filtered.slice(offset, offset + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      facets,
    });
  });

  app.get(`${API_PREFIX}/products/:id`, async (request, response) => {
    const storedProduct = await repository.findById(request.params.id);
    const baseProducts = storedProduct
      ? (await repository.findAll()).map(withoutMongoId)
      : [];
    const product = storedProduct
      ? applyDailyFlashOffers(baseProducts, new Date()).find(
          (item) => item.id === request.params.id,
        ) ?? withoutMongoId(storedProduct)
      : undefined;
    if (!product) {
      return response.status(404).json({
        error: { code: 'PRODUCT_NOT_FOUND', message: 'Produto não encontrado.' },
      });
    }
    return response.json(product);
  });

  app.use((request, response) =>
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint não encontrado.' } }),
  );

  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    console.error('Erro ao consultar o catálogo de produtos.', error);
    return response.status(500).json({
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'Não foi possível consultar os produtos.' },
    });
  });

  return app;
}

function compareProducts(first, second, sort) {
  switch (sort) {
    case 'melhor_avaliados':
      return second.rating - first.rating || (second.weeklySales ?? 0) - (first.weeklySales ?? 0);
    case 'menor_preco':
      return first.price - second.price;
    case 'maior_preco':
      return second.price - first.price;
    default:
      return (second.weeklySales ?? 0) - (first.weeklySales ?? 0) || second.rating - first.rating;
  }
}

function createFacets(products) {
  const brands = [...new Set(
    products.map((product) => product.brand).filter((brand) => brand && brand !== 'none'),
  )].sort((first, second) => first.localeCompare(second, 'pt-BR'));
  const categoryCounts = Object.fromEntries(
    PRODUCT_CATEGORIES.map((category) => [
      category,
      products.filter((product) => product.category === category).length,
    ]),
  );

  return {
    brands,
    maxPrice: Math.max(...products.map((product) => product.price), 0),
    categoryCounts,
  };
}

function normalizeText(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}

function stableProductHash(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

const INVALID = Symbol('invalid-query');

function readSingleValue(value, name, response) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    invalidQuery(response, `${name} deve ser um único valor.`);
    return INVALID;
  }
  return value;
}

function readNumber(value, name, response) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    invalidQuery(response, `${name} deve ser um número válido.`);
    return INVALID;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    invalidQuery(response, `${name} deve ser um número válido.`);
    return INVALID;
  }
  return number;
}

function readInteger(value, name, minimum, response, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    invalidQuery(response, `${name} deve ser um inteiro maior ou igual a ${minimum}.`);
    return INVALID;
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < minimum) {
    invalidQuery(response, `${name} deve ser um inteiro maior ou igual a ${minimum}.`);
    return INVALID;
  }
  return number;
}

function readBoolean(value, name, response) {
  if (value === undefined) return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  invalidQuery(response, `${name} deve ser true ou false.`);
  return INVALID;
}

function readBrands(value) {
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return values.flatMap((item) =>
    typeof item === 'string' ? item.split(',').map((brand) => brand.trim()).filter(Boolean) : [],
  );
}

function invalidQuery(response, message) {
  return response.status(400).json({ error: { code: 'INVALID_QUERY', message } });
}

function withoutMongoId(product) {
  const { _id, ...serializedProduct } = product;
  return serializedProduct;
}

export async function startServer() {
  const database = await getDatabase();
  const repository = createProductsRepository(database);
  const insertedCount = await repository.seedIfEmpty(sourceProducts);
  if (insertedCount > 0) {
    console.log(`Seed inicial: ${insertedCount} produtos inseridos em agroagrega.products.`);
  }

  const app = createApp(repository);
  const port = Number(process.env.PORT ?? 3000);
  return app.listen(port, () => console.log(`AgroAgrega API ouvindo na porta ${port}.`));
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  startServer().catch((error) => {
    console.error('Falha ao iniciar o backend AgroAgrega.', error);
    process.exitCode = 1;
  });
}
