import { model, Types } from 'mongoose';
import { Cart, CartSchema } from './cart.schema.js';

const CartModel = model(Cart.name, CartSchema);

const validCart = {
  userId: new Types.ObjectId(),
  items: [
    {
      productId: new Types.ObjectId(),
      quantity: 2,
    },
    {
      productId: new Types.ObjectId(),
      quantity: 3,
    },
  ],
};

const makeCart = (overrides: Record<string, unknown> = {}) => {
  return new CartModel({ ...validCart, ...overrides });
};

describe('CartSchema', () => {
  it('aceita um carrinho válido', async () => {
    await expect(makeCart().validate()).resolves.toBeUndefined();
  });
  it('recusa sem userId', async () => {
    const err = await makeCart({ userId: undefined })
      .validate()
      .catch((e) => e);
    expect(err?.errors.userId).toBeDefined();
  });
  it('usa lista vazia quando não recebe items', () => {
    const cart = makeCart({ items: undefined });
    expect(cart.items).toEqual([]);
  });
  it('Quantidade falha em 0', async () => {
    const err = await makeCart({
      items: [{ productId: new Types.ObjectId(), quantity: 0 }],
    })
      .validate()
      .catch((e) => e);
    expect(err?.errors['items.0.quantity']).toBeDefined();
  });
  it('Quantidade falha acima de 99', async () => {
    const err = await makeCart({
      items: [{ productId: new Types.ObjectId(), quantity: 100 }],
    })
      .validate()
      .catch((e) => e);
    expect(err?.errors['items.0.quantity']).toBeDefined();
  });
  it('Recusa quantidade fracionada', async () => {
    const err = await makeCart({
      items: [{ productId: new Types.ObjectId(), quantity: 1.5 }],
    })
      .validate()
      .catch((e) => e);
    expect(err?.errors['items.0.quantity']).toBeDefined();
  });
  it('recusa item sem productId', async () => {
    const err = await makeCart({
      items: [{ productId: undefined, quantity: 1 }],
    })
      .validate()
      .catch((e) => e);
    expect(err?.errors['items.0.productId']).toBeDefined();
  });
  it('item não ganha _id', async () => {
    const item = makeCart().toObject().items[0];
    expect(item).not.toHaveProperty('_id');
  });
});
