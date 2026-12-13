import { model, Types } from 'mongoose';
import { Product, ProductSchema } from './product.schema.js';

const ProductModel = model(Product.name, ProductSchema);

const validProduct = {
  title: 'Drone Agrícola X8',
  description: 'Mapeamento de lavouras com câmera multiespectral.',
  priceCents: 489990,
  category: 'Agricultura de Precisão',
  stock: 10,
  sellerId: new Types.ObjectId(),
  originCep: '20040002',
  catalogId: 'agro-013',
};

function makeProduct(overrides: Record<string, unknown> = {}) {
  return new ProductModel({ ...validProduct, ...overrides });
}

describe('ProductSchema', () => {
  it('aceita um produto válido', () => {
    expect(makeProduct().validateSync()).toBeUndefined();
  });

  describe('identificador do catálogo', () => {
    it('aceita um identificador válido', () => {
      expect(makeProduct().validateSync()).toBeUndefined();
    });

    it('recusa produto sem identificador', () => {
      const err = makeProduct({ catalogId: undefined }).validateSync();
      expect(err?.errors.catalogId).toBeDefined();
    });

    it('recusa identificador com caracteres inválidos', () => {
      const err = makeProduct({ catalogId: 'agro_013' }).validateSync();
      expect(err?.errors.catalogId).toBeDefined();
    });
  });

  describe('preço', () => {
    it('recusa preço com centavos quebrados (em reais)', () => {
      const err = makeProduct({ priceCents: 49.9 }).validateSync();
      expect(err?.errors.priceCents).toBeDefined();
    });

    it('recusa preço negativo', () => {
      const err = makeProduct({ priceCents: -1 }).validateSync();
      expect(err?.errors.priceCents).toBeDefined();
    });

    it('recusa preço original com centavos quebrados', () => {
      const err = makeProduct({ originalPriceCents: 59.9 }).validateSync();
      expect(err?.errors.originalPriceCents).toBeDefined();
    });
  });

  describe('estoque', () => {
    it('recusa estoque fracionado', () => {
      const err = makeProduct({ stock: 2.5 }).validateSync();
      expect(err?.errors.stock).toBeDefined();
    });

    it('recusa estoque negativo', () => {
      const err = makeProduct({ stock: -1 }).validateSync();
      expect(err?.errors.stock).toBeDefined();
    });
  });

  describe('categoria e marca', () => {
    it('recusa categoria fora da lista', () => {
      const err = makeProduct({ category: 'Brinquedos' }).validateSync();
      expect(err?.errors.category).toBeDefined();
    });

    it('recusa marca fora da lista', () => {
      const err = makeProduct({ brand: 'Nike' }).validateSync();
      expect(err?.errors.brand).toBeDefined();
    });

    it('aceita produto sem marca', () => {
      const doc = makeProduct();
      expect(doc.brand).toBeUndefined();
      expect(doc.validateSync()).toBeUndefined();
    });
  });

  describe('vendedor e origem', () => {
    it('recusa produto sem vendedor', () => {
      const err = makeProduct({ sellerId: undefined }).validateSync();
      expect(err?.errors.sellerId).toBeDefined();
    });

    it('recusa CEP de origem com hífen', () => {
      const err = makeProduct({ originCep: '20040-002' }).validateSync();
      expect(err?.errors.originCep).toBeDefined();
    });
  });

  describe('oferta relâmpago', () => {
    it('recusa desconto de 0%', () => {
      const err = makeProduct({
        flashOffer: { discountPercent: 0, endsAt: new Date() },
      }).validateSync();
      expect(err?.errors['flashOffer.discountPercent']).toBeDefined();
    });

    it('recusa desconto de 100%', () => {
      const err = makeProduct({
        flashOffer: { discountPercent: 100, endsAt: new Date() },
      }).validateSync();
      expect(err?.errors['flashOffer.discountPercent']).toBeDefined();
    });

    it('recusa oferta sem data de fim', () => {
      const err = makeProduct({
        flashOffer: { discountPercent: 20 },
      }).validateSync();
      expect(err?.errors['flashOffer.endsAt']).toBeDefined();
    });

    it('aceita oferta válida', () => {
      const err = makeProduct({
        flashOffer: { discountPercent: 20, endsAt: new Date() },
      }).validateSync();
      expect(err).toBeUndefined();
    });

    it('produto sem oferta não ganha oferta vazia', () => {
      expect(makeProduct().flashOffer).toBeUndefined();
    });
  });

  describe('defaults', () => {
    it('começa com avaliação zerada, ativo e sem imagens', () => {
      const doc = makeProduct();
      expect(doc.rating).toBe(0);
      expect(doc.reviewCount).toBe(0);
      expect(doc.weeklySales).toBe(0);
      expect(doc.active).toBe(true);
      expect(doc.images).toHaveLength(0);
    });

    it('recusa avaliação acima de 5', () => {
      const err = makeProduct({ rating: 5.1 }).validateSync();
      expect(err?.errors.rating).toBeDefined();
    });

    it('recusa quantidade de avaliações fracionada', () => {
      const err = makeProduct({ reviewCount: 1.5 }).validateSync();
      expect(err?.errors.reviewCount).toBeDefined();
    });
  });
});
