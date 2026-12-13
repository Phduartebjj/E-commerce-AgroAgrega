import { Types } from 'mongoose';
import type { FrontProduct } from '../data/products.data.js';
import { toProductDocument } from './product.mapper.js';

const sellerId = new Types.ObjectId();

const frontProduct: FrontProduct = {
  catalogId: '2dsoifjasdf-1234-5678-90ab-cdefghijklmn',
  title: 'Sementes de milho híbrido SafraMax 5 kg',
  description:
    'Semente de alta produtividade com vigor e uniformidade no plantio.',
  category: 'Insumos',
  brand: 'SafraMax',
  price: 189.9,
  images: ['assets/images/generated-products/product-002.webp'],
  rating: 4.8,
  reviewCount: 2,
};

describe('toProductDocument', () => {
  it('preserva o identificador do catálogo', () => {
    const doc = toProductDocument(frontProduct, sellerId);

    expect(doc.catalogId).toBe(frontProduct.catalogId);
  });

  it('converte o preço de reais para centavos inteiros', () => {
    const doc = toProductDocument({ ...frontProduct, price: 269.9 }, sellerId);
    // sem o Math.round, 269.9 * 100 daria 26989.999999999996
    expect(doc.priceCents).toBe(26990);
  });

  it('converte o preço original quando ele existe', () => {
    const doc = toProductDocument(
      { ...frontProduct, originalPrice: 229.9 },
      sellerId,
    );
    expect(doc.originalPriceCents).toBe(22990);
  });

  it('não cria originalPriceCents quando o produto não tem preço original', () => {
    const doc = toProductDocument(frontProduct, sellerId);
    expect(doc).not.toHaveProperty('originalPriceCents');
  });

  it('remove os campos em reais e acrescenta vendedor e CEP de origem', () => {
    const doc = toProductDocument(
      { ...frontProduct, originalPrice: 229.9 },
      sellerId,
    );
    expect(doc).not.toHaveProperty('price');
    expect(doc).not.toHaveProperty('originalPrice');
    expect(doc.sellerId).toBe(sellerId);
    expect(doc.originCep).toBe('20211060');
  });

  it('mantém os demais campos do produto', () => {
    const doc = toProductDocument(frontProduct, sellerId);
    expect(doc.title).toBe(frontProduct.title);
    expect(doc.category).toBe('Insumos');
    expect(doc.images).toEqual(frontProduct.images);
  });
});
