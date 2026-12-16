import { describe, expect, it } from 'vitest';
import type { Schema } from 'mongoose';
import { CartSchema } from '../modules/carts/schemas/cart.schema.js';
import { OrderSchema } from '../modules/orders/schemas/order.schema.js';
import { ProductSchema } from '../modules/products/schemas/product.schema.js';
import { QuestionSchema } from '../modules/questions/schemas/question.schema.js';
import { ReviewSchema } from '../modules/reviews/schemas/review.schema.js';
import { UserSchema } from '../modules/users/schemas/user.schema.js';

// Regression: `type: Types.ObjectId` in @Prop turned these paths into Mixed,
// so string ids from the JWT/route were not cast and queries found nothing.
const cases: Array<[string, Schema, string]> = [
  ['orders.userId', OrderSchema, 'userId'],
  ['orders.items.productId', OrderSchema, 'items.productId'],
  ['orders.items.sellerId', OrderSchema, 'items.sellerId'],
  ['carts.userId', CartSchema, 'userId'],
  ['carts.items.productId', CartSchema, 'items.productId'],
  ['products.sellerId', ProductSchema, 'sellerId'],
  ['reviews.userId', ReviewSchema, 'userId'],
  ['reviews.productId', ReviewSchema, 'productId'],
  ['questions.userId', QuestionSchema, 'userId'],
  ['questions.productId', QuestionSchema, 'productId'],
];

describe('ObjectId reference paths', () => {
  it.each(cases)('%s is an ObjectId path', (_label, schema, path) => {
    expect(schema.path(path)?.instance).toBe('ObjectId');
  });

  it('users.favorites holds ObjectIds', () => {
    const favorites = UserSchema.path('favorites') as unknown as {
      caster?: { instance?: string };
      embeddedSchemaType?: { instance?: string };
    };
    const inner = favorites.embeddedSchemaType ?? favorites.caster;
    expect(inner?.instance).toBe('ObjectId');
  });
});
