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
  it('converte os IDs do JWT e do produto para ObjectId', () => {
    const cart = makeCart({
      userId: validCart.userId.toString(),
      items: [
        { productId: validCart.items[0].productId.toString(), quantity: 1 },
      ],
    });
    expect(cart.userId).toBeInstanceOf(Types.ObjectId);
    expect(cart.items[0].productId).toBeInstanceOf(Types.ObjectId);
    expect(cart.userId.equals(validCart.userId)).toBe(true);
    expect(cart.items[0].productId.equals(validCart.items[0].productId)).toBe(
      true,
    );
  });

  it('rejeita IDs inválidos de usuário e produto', async () => {
    const cart = makeCart({
      userId: 'invalid',
      items: [{ productId: 'invalid', quantity: 1 }],
    });
    await expect(cart.validate()).rejects.toMatchObject({
      errors: {
        userId: expect.anything(),
        'items.0.productId': expect.anything(),
      },
    });
  });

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
  it('quantidade falha em 0', async () => {
    const err = await makeCart({
      items: [{ productId: new Types.ObjectId(), quantity: 0 }],
    })
      .validate()
      .catch((e) => e);
    expect(err?.errors['items.0.quantity']).toBeDefined();
  });
  it('quantidade falha acima de 99', async () => {
    const err = await makeCart({
      items: [{ productId: new Types.ObjectId(), quantity: 100 }],
    })
      .validate()
      .catch((e) => e);
    expect(err?.errors['items.0.quantity']).toBeDefined();
  });
  it('recusa quantidade fracionada', async () => {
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
  it('item não ganha _id', () => {
    const item = makeCart().toObject().items[0];
    expect(item).not.toHaveProperty('_id');
  });
});
