import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Error as MongooseError, Model, Types } from 'mongoose';
import { ProductsService } from '../products/products.service.js';
import { Cart, type CartItem } from './schemas/cart.schema.js';
import type { CartDto } from './dto/cart.dto.js';

type Items = CartDto['items'];

@Injectable()
export class CartsService {
  constructor(
    @InjectModel(Cart.name) private readonly carts: Model<Cart>,
    private readonly products: ProductsService,
  ) {}

  async get(userId: string) {
    const cart = await this.carts.findOne({ userId });
    return this.present(cart?.items ?? []);
  }

  async replace(userId: string, items: Items) {
    const result = await this.present(items, true);
    await this.carts.updateOne(
      { userId },
      { $set: { items }, $inc: { __v: 1 } },
      { upsert: true, runValidators: true },
    );
    return result;
  }

  async merge(userId: string, items: Items) {
    if (!items.length) return this.get(userId);
    await this.present(items, true);

    // Retry if another session saved or created the cart during this merge.
    for (let attempt = 0; attempt < 3; attempt++) {
      const cart =
        (await this.carts.findOne({ userId })) ?? new this.carts({ userId });
      const byId = new Map(
        cart.items.map((item) => [item.productId.toString(), item]),
      );
      for (const { productId, quantity } of items) {
        const existing = byId.get(productId);
        if (existing)
          existing.quantity = Math.min(99, existing.quantity + quantity);
        else
          cart.items.push({
            productId: new Types.ObjectId(productId),
            quantity,
          });
      }
      try {
        await cart.save();
        return this.present(cart.items);
      } catch (error) {
        if (
          !(error instanceof MongooseError.VersionError) &&
          !(error instanceof Error && 'code' in error && error.code === 11000)
        )
          throw error;
      }
    }
    throw new ConflictException(
      'Carrinho alterado em outra sessão. Tente novamente.',
    );
  }

  private async present(items: CartItem[] | Items, requireActive = false) {
    if (!items.length) return { items: [], subtotalCents: 0 };
    const products = await this.products.findActiveByIds(
      items.map((i) => i.productId.toString()),
    );
    const byId = new Map(products.map((product) => [product.id, product]));
    const lines = items.flatMap((item) => {
      const productId = item.productId.toString();
      const product = byId.get(productId);
      if (!product) {
        if (requireActive)
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Produto indisponível.',
            details: { productId },
          });
        return [];
      }
      return [{ productId, quantity: item.quantity, product }];
    });
    return {
      items: lines,
      subtotalCents: lines.reduce(
        (sum, line) => sum + line.product.priceCents * line.quantity,
        0,
      ),
    };
  }
}
