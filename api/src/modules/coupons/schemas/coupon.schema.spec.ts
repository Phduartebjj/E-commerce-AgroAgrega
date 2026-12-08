import { model } from 'mongoose';
import { Coupon, CouponSchema } from './coupon.schema.js';

const CouponModel = model(Coupon.name, CouponSchema);

const validCoupon = { code: 'AGRO20', discountPercent: 20 };

function makeCoupon(overrides: Record<string, unknown> = {}) {
  return new CouponModel({ ...validCoupon, ...overrides });
}

describe('CouponSchema', () => {
  it('aceita um cupom válido', () => {
    expect(makeCoupon().validateSync()).toBeUndefined();
  });

  describe('código', () => {
    it('guarda o código em maiúsculo e sem espaços nas pontas', () => {
      const doc = makeCoupon({ code: '  agro20 ' });
      expect(doc.code).toBe('AGRO20');
      expect(doc.validateSync()).toBeUndefined();
    });

    it('recusa código com hífen', () => {
      const err = makeCoupon({ code: 'AGRO-20' }).validateSync();
      expect(err?.errors.code).toBeDefined();
    });

    it('recusa código com espaço no meio', () => {
      const err = makeCoupon({ code: 'AGRO 20' }).validateSync();
      expect(err?.errors.code).toBeDefined();
    });

    it('recusa código com mais de 30 caracteres', () => {
      const err = makeCoupon({ code: 'A'.repeat(31) }).validateSync();
      expect(err?.errors.code).toBeDefined();
    });

    it('recusa cupom sem código', () => {
      const err = makeCoupon({ code: undefined }).validateSync();
      expect(err?.errors.code).toBeDefined();
    });
  });

  describe('desconto', () => {
    it('recusa desconto de 0%', () => {
      const err = makeCoupon({ discountPercent: 0 }).validateSync();
      expect(err?.errors.discountPercent).toBeDefined();
    });

    it('recusa desconto de 100%', () => {
      const err = makeCoupon({ discountPercent: 100 }).validateSync();
      expect(err?.errors.discountPercent).toBeDefined();
    });

    it('recusa desconto fracionado', () => {
      const err = makeCoupon({ discountPercent: 12.5 }).validateSync();
      expect(err?.errors.discountPercent).toBeDefined();
    });

    it('aceita os limites de 1% e 99%', () => {
      expect(makeCoupon({ discountPercent: 1 }).validateSync()).toBeUndefined();
      expect(
        makeCoupon({ discountPercent: 99 }).validateSync(),
      ).toBeUndefined();
    });
  });

  describe('validade e defaults', () => {
    it('aceita cupom sem datas (vale sempre)', () => {
      const doc = makeCoupon();
      expect(doc.validFrom).toBeUndefined();
      expect(doc.validUntil).toBeUndefined();
      expect(doc.validateSync()).toBeUndefined();
    });

    it('aceita cupom com período de validade', () => {
      const err = makeCoupon({
        validFrom: new Date('2026-12-01'),
        validUntil: new Date('2026-12-31'),
      }).validateSync();
      expect(err).toBeUndefined();
    });

    it('nasce ativo e aberto a todos', () => {
      const doc = makeCoupon();
      expect(doc.active).toBe(true);
      expect(doc.membersOnly).toBe(false);
    });
  });
});
