import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import { User } from '../users/schemas/user.schema.js';
import { CartsService } from '../carts/carts.service.js';
import { Coupon } from './schemas/coupon.schema.js';

const day = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function unavailable() {
  return new NotFoundException({
    code: 'COUPON_NOT_FOUND',
    message: 'Cupom inválido ou indisponível.',
  });
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private readonly coupons: Model<Coupon>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly carts: CartsService,
  ) {}

  async validate(code: string, userId: string) {
    const { subtotalCents } = await this.carts.get(userId);
    return this.applyCoupon(code, userId, subtotalCents);
  }

  async applyCoupon(
    input: string,
    userId: string,
    subtotalCents: number,
    session: ClientSession | null = null,
  ) {
    const now = new Date();
    const match = /^([A-Z0-9]{1,30})(?:-(\d{8}))?$/.exec(
      input.trim().toUpperCase(),
    );
    if (
      !match ||
      (match[2] && match[2] !== day.format(now).replaceAll('-', ''))
    )
      throw unavailable();

    const code = match[1];
    const coupon = await this.coupons
      .findOne({ code, active: true })
      .session(session)
      .exec();
    if (!coupon) throw unavailable();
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
      const user = await this.users
        .findById(userId, 'agroPlus.active')
        .session(session)
        .exec();
      if (user?.agroPlus?.active !== true) {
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
