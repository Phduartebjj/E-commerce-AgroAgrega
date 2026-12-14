import { cartSchema } from './cart.dto.js';

describe('cartSchema', () => {
  const item = { productId: 'a'.repeat(24), quantity: 1 };

  it('accepts an empty replacement and the maximum quantity', () => {
    expect(cartSchema.parse({ items: [] }).items).toEqual([]);
    expect(
      cartSchema.parse({ items: [{ ...item, quantity: 99 }] }).items[0]
        .quantity,
    ).toBe(99);
  });

  it.each([
    { items: [item], userId: 'another-user' },
    { items: [{ ...item, priceCents: 1 }] },
    { items: [{ ...item, productId: 'bad-id' }] },
    { items: [item, { ...item, productId: item.productId.toUpperCase() }] },
    ...[0, -1, 1.5, 100, '2'].map((quantity) => ({
      items: [{ ...item, quantity }],
    })),
  ])('rejects invalid payload %j', (body) => {
    expect(cartSchema.safeParse(body).success).toBe(false);
  });
});
