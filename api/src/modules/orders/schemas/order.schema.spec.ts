import { model, Types } from 'mongoose';
import { Order, OrderSchema } from './order.schema.js';

const OrderModel = model(Order.name, OrderSchema);

const validItem = {
  productId: new Types.ObjectId(),
  sellerId: new Types.ObjectId(),
  title: 'Sensor de Umidade',
  image: 'https://exemplo.com/sensor.jpg',
  unitPriceCents: 4990,
  quantity: 2,
  subtotalCents: 9980,
};

const validOrder = {
  userId: new Types.ObjectId(),
  items: [validItem],
  subtotalCents: 9980,
  shippingCents: 1500,
  totalCents: 11480,
  paymentMethod: 'PIX',
  shippingAddress: {
    fullName: 'Maria Silva',
    cep: '20000000',
    address: 'Rua A',
    number: '10',
    neighborhood: 'Centro',
    city: 'Rio de Janeiro',
    state: 'RJ',
  },
};

const makeOrder = (overrides: Record<string, unknown> = {}) =>
  new OrderModel({ ...validOrder, ...overrides });

const getErrors = async (overrides: Record<string, unknown>) => {
  const err = await makeOrder(overrides)
    .validate()
    .catch((e) => e);
  return err?.errors;
};

describe('OrderSchema', () => {
  it('aceita um pedido válido', async () => {
    await expect(makeOrder().validate()).resolves.toBeUndefined();
  });

  it('recusa pedido sem itens', async () => {
    const errors = await getErrors({ items: [] });
    expect(errors?.items).toBeDefined();
  });

  it('recusa forma de pagamento inválida', async () => {
    const errors = await getErrors({ paymentMethod: 'DINHEIRO' });
    expect(errors?.paymentMethod).toBeDefined();
  });

  it('recusa sem endereço de entrega', async () => {
    const errors = await getErrors({ shippingAddress: undefined });
    expect(errors?.shippingAddress).toBeDefined();
  });

  it('status nasce como PENDING', () => {
    expect(makeOrder().status).toBe('PENDING');
  });

  it('discountCents nasce como 0', () => {
    expect(makeOrder().discountCents).toBe(0);
  });

  it('recusa preço com fração de centavo', async () => {
    const errors = await getErrors({
      items: [{ ...validItem, unitPriceCents: 49.9 }],
    });
    expect(errors?.['items.0.unitPriceCents']).toBeDefined();
  });

  it('recusa total negativo', async () => {
    const errors = await getErrors({ totalCents: -1 });
    expect(errors?.totalCents).toBeDefined();
  });

  it('recusa quantidade 0 no item', async () => {
    const errors = await getErrors({
      items: [{ ...validItem, quantity: 0 }],
    });
    expect(errors?.['items.0.quantity']).toBeDefined();
  });

  it('recusa CEP com hífen no endereço', async () => {
    const errors = await getErrors({
      shippingAddress: { ...validOrder.shippingAddress, cep: '20000-000' },
    });
    expect(errors?.['shippingAddress.cep']).toBeDefined();
  });

  it('converte couponCode para maiúsculo', () => {
    expect(makeOrder({ couponCode: 'agro20' }).couponCode).toBe('AGRO20');
  });

  it('não cria _id nos itens nem no endereço', () => {
    const order = makeOrder().toObject();
    expect(order.items[0]).not.toHaveProperty('_id');
    expect(order.shippingAddress).not.toHaveProperty('_id');
  });

  it('define índices para as consultas de pedidos', () => {
    const indexes = OrderSchema.indexes().map(([fields]) => fields);

    expect(indexes).toContainEqual({ userId: 1, createdAt: -1 });
    expect(indexes).toContainEqual({ status: 1, createdAt: -1 });
    expect(indexes).toContainEqual({ createdAt: -1 });
  });
});
