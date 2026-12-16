import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import { Cart } from '../carts/schemas/cart.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { Coupon } from './schemas/coupon.schema.js';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function saoPauloDateKey(date: Date) {
  const parts = dateFormatter.formatToParts(date);
  return ['year', 'month', 'day']
    .map((type) => parts.find((part) => part.type === type)!.value)
    .join('');
}

function couponNotFound() {
  return new NotFoundException({
    code: 'COUPON_NOT_FOUND',
    message: 'Cupom não encontrado ou inativo.',
  });
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private readonly coupons: Model<Coupon>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Cart.name) private readonly carts: Model<Cart>,
  ) {}

  async validateCoupon(code: string, userId: string) {
    const cart = await this.carts
      .findOne({ userId })
      .select('items')
      .populate<{
        items: { productId: { priceCents: number } | null; quantity: number }[];
      }>({
        path: 'items.productId',
        match: { active: true },
        select: 'priceCents',
      })
      .exec();
    const subtotalCents =
      cart?.items.reduce(
        (sum, item) => sum + (item.productId?.priceCents ?? 0) * item.quantity,
        0,
      ) ?? 0;
    return this.applyCoupon(code, userId, subtotalCents);
  }

  async applyCoupon(
    input: string,
    userId: string,
    subtotalCents: number,
    session?: ClientSession,
  ) {
    const now = new Date();
    const match = input
      .trim()
      .toUpperCase()
      .match(/^([A-Z0-9]{1,30})(?:-(\d{8}))?$/);
    if (!match || (match[2] && match[2] !== saoPauloDateKey(now))) {
      throw couponNotFound();
    }
    const code = match[1];
    const query = this.coupons.findOne({ code, active: true });
    if (session) query.session(session);
    const coupon = await query.exec();
    if (!coupon) throw couponNotFound();

    if (
      (coupon.validFrom && now < coupon.validFrom) ||
      (coupon.validUntil && now > coupon.validUntil)
    ) {
      throw new UnprocessableEntityException({
        code: 'COUPON_EXPIRED',
        message: 'Cupom fora do período de validade.',
      });
    }

    if (coupon.membersOnly) {
      const member = await this.users
        .exists({ _id: userId, 'agroPlus.active': true })
        .session(session ?? null)
        .exec();
      if (!member) {
        throw new ForbiddenException({
          code: 'COUPON_MEMBERS_ONLY',
          message: 'Cupom exclusivo para membros Agro+.',
        });
      }
    }
    const { discountPercent } = coupon;
    return {
      code,
      discountPercent,
      discountCents: Math.round((subtotalCents * discountPercent) / 100),
    };
  }
}
