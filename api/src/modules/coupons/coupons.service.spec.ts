import { vi } from 'vitest';
import type { Model } from 'mongoose';
import type { CartsService } from '../carts/carts.service.js';
import type { User } from '../users/schemas/user.schema.js';
import type { Coupon } from './schemas/coupon.schema.js';
import { CouponsService } from './coupons.service.js';
import { validateCouponSchema } from './dto/validate-coupon.dto.js';

describe('CouponsService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T02:59:59Z'));
  });
  afterEach(() => vi.useRealTimers());

  function setup(coupon: Partial<Coupon> | null = {}, active = false) {
    const findOne = vi.fn().mockReturnValue({
      session: vi.fn().mockReturnThis(),
      exec: vi
        .fn()
        .mockResolvedValue(coupon && { discountPercent: 20, ...coupon }),
    });
    const findById = vi.fn().mockReturnValue({
      session: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue({ agroPlus: { active } }),
    });
    const get = vi.fn().mockResolvedValue({ subtotalCents: 26989 });
    const service = new CouponsService(
      { findOne } as unknown as Model<Coupon>,
      { findById } as unknown as Model<User>,
      { get } as unknown as CartsService,
    );
    return { service, findOne, get };
  }

  it.each([' agro20 ', 'AGRO20-20261211'])(
    'validates %s with saved prices',
    async (code) => {
      const { service, findOne, get } = setup();
      expect(await service.validate(code, 'buyer')).toEqual({
        code: 'AGRO20',
        discountPercent: 20,
        discountCents: 5398,
      });
      expect(get).toHaveBeenCalledWith('buyer');
      expect(findOne).toHaveBeenCalledWith({ code: 'AGRO20', active: true });
    },
  );

  it.each(['AGRO20-20261210', 'AGRO20-20261212', 'AGRO20-123'])(
    'rejects %s before lookup',
    async (code) => {
      const { service, findOne } = setup();
      await expect(service.validate(code, 'buyer')).rejects.toMatchObject({
        status: 404,
        response: { code: 'COUPON_NOT_FOUND' },
      });
      expect(findOne).not.toHaveBeenCalled();
    },
  );

  it.each([
    [null, 404, 'COUPON_NOT_FOUND'],
    [{ validUntil: new Date('2026-12-10') }, 422, 'COUPON_EXPIRED'],
    [{ validFrom: new Date('2026-12-13') }, 422, 'COUPON_EXPIRED'],
    [{ membersOnly: true }, 403, 'COUPON_MEMBERS_ONLY'],
  ] as const)('rejects unavailable coupon %j', async (coupon, status, code) => {
    await expect(
      setup(coupon).service.validate('AGRO20', 'buyer'),
    ).rejects.toMatchObject({ status, response: { code } });
  });

  it('allows members and uses the order subtotal for checkout', async () => {
    const { service, get } = setup({ membersOnly: true }, true);
    expect(
      (await service.applyCoupon('AGRO20', 'buyer', 123)).discountCents,
    ).toBe(25);
    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    { code: ' ' },
    { code: 123 },
    { code: 'A'.repeat(41) },
    { code: 'AGRO20', subtotalCents: 999 },
  ])('rejects %j', (body) => {
    expect(validateCouponSchema.safeParse(body).success).toBe(false);
  });
});
