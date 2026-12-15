import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Model } from 'mongoose';
import { User } from '../users/schemas/user.schema.js';
import { Order } from '../orders/schemas/order.schema.js';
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

function alreadyUsed() {
  return new ConflictException({
    code: 'COUPON_ALREADY_USED',
    message: 'Você já usou o AGRO20. O desconto é válido uma vez por conta.',
  });
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private readonly coupons: Model<Coupon>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly carts: CartsService,
    @InjectModel(Order.name) private readonly orders: Model<Order>,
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
    if (coupon.membersOnly || code === 'AGRO20') {
      const user = await this.users
        .findById(userId, 'agroPlus.active agro20UsedAt')
        .session(session)
        .exec();
      if (user?.agroPlus?.active !== true) {
        throw new ForbiddenException({
          code: 'COUPON_MEMBERS_ONLY',
          message: 'Cupom exclusivo para membros Agro+.',
        });
      }
      if (code === 'AGRO20') {
        // Also honor orders created before the account marker was introduced.
        if (
          user.agro20UsedAt ||
          (await this.orders
            .exists({
              userId: { $in: [user._id, userId] },
              couponCode: /^AGRO20(?:-\d{8})?$/i,
            })
            .session(session)
            .exec())
        )
          throw alreadyUsed();
      }
    }

    const { discountPercent } = coupon;
    return {
      code,
      discountPercent,
      discountCents: Math.round((subtotalCents * discountPercent) / 100),
    };
  }

  // The current demo checkout stores orders in the browser, not in OrdersService.
  async redeemDemoAgro20(input: string, userId: string) {
    const preview = await this.validate(input, userId);
    if (preview.code !== 'AGRO20' || preview.discountCents <= 0) {
      throw new BadRequestException(
        'Selecione itens e aplique o AGRO20 antes de finalizar.',
      );
    }
    await this.recordAgro20(userId, null);
    return preview;
  }

  async recordAgro20(userId: string, session: ClientSession | null) {
    const result = await this.users
      .updateOne(
        { _id: userId, 'agroPlus.active': true, agro20UsedAt: null },
        { $set: { agro20UsedAt: new Date() } },
        { session: session ?? undefined },
      )
      .exec();
    if (!result.modifiedCount) throw alreadyUsed();
  }
}
