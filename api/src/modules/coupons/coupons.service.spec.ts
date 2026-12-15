import { vi } from 'vitest';
import type { Model } from 'mongoose';
import type { CartsService } from '../carts/carts.service.js';
import type { User } from '../users/schemas/user.schema.js';
import type { Order } from '../orders/schemas/order.schema.js';
import type { Coupon } from './schemas/coupon.schema.js';
import { CouponsService } from './coupons.service.js';
import { validateCouponSchema } from './dto/validate-coupon.dto.js';

describe('CouponsService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T02:59:59Z'));
  });
  afterEach(() => vi.useRealTimers());

  function setup(
    coupon: Partial<Coupon> | null = {},
    active = true,
    used = false,
  ) {
    const findOne = vi.fn().mockReturnValue({
      session: vi.fn().mockReturnThis(),
      exec: vi
        .fn()
        .mockResolvedValue(coupon && { discountPercent: 20, ...coupon }),
    });
    const findById = vi.fn().mockReturnValue({
      session: vi.fn().mockReturnThis(),
      exec: vi
        .fn()
        .mockResolvedValue({
          _id: 'buyer',
          agroPlus: { active },
          agro20UsedAt: used ? new Date() : undefined,
        }),
    });
    const exists = vi.fn().mockReturnValue({
      session: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(null),
    });
    const updateOne = vi
      .fn()
      .mockReturnValue({
        exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
      });
    const get = vi.fn().mockResolvedValue({ subtotalCents: 26989 });
    const service = new CouponsService(
      { findOne } as unknown as Model<Coupon>,
      { findById, updateOne } as unknown as Model<User>,
      { get } as unknown as CartsService,
      { exists } as unknown as Model<Order>,
    );
    return { service, findOne, get, updateOne, exists };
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
      setup(coupon, false).service.validate('AGRO20', 'buyer'),
    ).rejects.toMatchObject({ status, response: { code } });
  });

  it('does not spend AGRO20 on previews or when editing the cart', async () => {
    const { service, updateOne } = setup();
    await service.validate('AGRO20', 'buyer');
    await service.validate('agro20-20261211', 'buyer');
    expect(updateOne).not.toHaveBeenCalled();
  });

  it.each([' agro20 ', 'AGRO20-20261211'])(
    'rejects a previous redemption of %s',
    async (code) => {
      const { service } = setup({}, true, true);
      await expect(service.validate(code, 'buyer')).rejects.toMatchObject({
        status: 409,
        response: { code: 'COUPON_ALREADY_USED' },
      });
    },
  );

  it('rejects a concurrent claim without double spending', async () => {
    const { service, updateOne } = setup();
    updateOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ modifiedCount: 0 }),
    });
    await expect(
      service.redeemDemoAgro20('AGRO20', 'buyer'),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'COUPON_ALREADY_USED' },
    });
  });

  it('does not restrict other campaigns', async () => {
    const { service, exists } = setup({}, true, true);
    expect((await service.validate('CAMPO15', 'buyer')).code).toBe('CAMPO15');
    expect(exists).not.toHaveBeenCalled();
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
