import type { Model } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cart } from '../carts/schemas/cart.schema.js';
import type { User } from '../users/schemas/user.schema.js';
import { CouponsService } from './coupons.service.js';
import { validateCouponSchema } from './dto/validate-coupon.dto.js';
import type { Coupon } from './schemas/coupon.schema.js';

const userId = '665f12345678901234567890';
function setup(coupon: Partial<Coupon> | null = {}) {
  const coupons = {
    findOne: vi.fn().mockReturnValue({
      exec: vi
        .fn()
        .mockResolvedValue(coupon && { discountPercent: 20, ...coupon }),
    }),
  };
  const users = {
    exists: vi.fn().mockReturnValue({
      session: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(null),
    }),
  };
  const cartQuery = {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    exec: vi.fn().mockResolvedValue(null),
  };
  const carts = { findOne: vi.fn().mockReturnValue(cartQuery) };
  const service = new CouponsService(
    coupons as unknown as Model<Coupon>,
    users as unknown as Model<User>,
    carts as unknown as Model<Cart>,
  );
  return { service, coupons, users, carts, cartQuery };
}

describe('CouponsService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T02:59:59Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(['  agro20 ', 'AGRO20-20261211'])(
    'normaliza %s e arredonda em centavos',
    async (code) => {
      const { service, coupons } = setup();
      await expect(service.applyCoupon(code, userId, 26989)).resolves.toEqual({
        code: 'AGRO20',
        discountPercent: 20,
        discountCents: 5398,
      });
      expect(coupons.findOne).toHaveBeenCalledWith({
        code: 'AGRO20',
        active: true,
      });
    },
  );

  it('recusa o código de ontem à meia-noite em São Paulo', async () => {
    vi.advanceTimersByTime(1000);
    const { service, coupons } = setup();
    await expect(
      service.applyCoupon('AGRO20-20261211', userId, 100),
    ).rejects.toMatchObject({
      status: 404,
      response: { code: 'COUPON_NOT_FOUND' },
    });
    expect(coupons.findOne).not.toHaveBeenCalled();
  });

  it('recusa cupom inexistente ou inativo', async () => {
    await expect(
      setup(null).service.applyCoupon('AGRO20', userId, 100),
    ).rejects.toMatchObject({
      status: 404,
      response: { code: 'COUPON_NOT_FOUND' },
    });
  });

  it.each([
    { validUntil: new Date('2026-12-11') },
    { validFrom: new Date('2026-12-13') },
  ])('recusa cupom fora da validade %o', async (dates) => {
    await expect(
      setup(dates).service.applyCoupon('AGRO20', userId, 100),
    ).rejects.toMatchObject({
      status: 422,
      response: { code: 'COUPON_EXPIRED' },
    });
  });

  it('exige Agro+ ativo para cupons exclusivos', async () => {
    const { service, users } = setup({ membersOnly: true });
    await expect(
      service.applyCoupon('AGRO20', userId, 100),
    ).rejects.toMatchObject({
      status: 403,
      response: { code: 'COUPON_MEMBERS_ONLY' },
    });
    expect(users.exists).toHaveBeenCalledWith({
      _id: userId,
      'agroPlus.active': true,
    });
  });

  it('usa o carrinho salvo e desconsidera produtos indisponíveis', async () => {
    const { service, carts, cartQuery } = setup();
    cartQuery.exec.mockResolvedValue({
      items: [
        { productId: { priceCents: 1500 }, quantity: 2 },
        { productId: { priceCents: 500 }, quantity: 1 },
        { productId: null, quantity: 3 },
      ],
    });
    await expect(
      service.validateCoupon('AGRO20', userId),
    ).resolves.toMatchObject({ discountCents: 700 });
    expect(carts.findOne).toHaveBeenCalledWith({ userId });
    expect(cartQuery.populate).toHaveBeenCalledWith(
      expect.objectContaining({ match: { active: true } }),
    );
  });

  it('retorna desconto zero sem carrinho', async () => {
    await expect(
      setup().service.validateCoupon('AGRO20', userId),
    ).resolves.toMatchObject({ discountCents: 0 });
  });
});

describe('validateCouponSchema', () => {
  it.each([
    { code: ' ' },
    { code: 'A'.repeat(41) },
    { code: 123 },
    { code: 'AGRO20', subtotalCents: 100 },
  ])('recusa %o', (body) => {
    expect(validateCouponSchema.safeParse(body).success).toBe(false);
  });
});
