import { createOrderSchema } from './create-order.dto.js';

const validOrder = {
  items: [
    {
      productId: '665f1a2b3c4d5e6f7a8b9c0d',
      quantity: 2,
    },
  ],
  shippingAddress: {
    fullName: 'Maria Silva',
    cep: '20000-000',
    address: 'Rua A',
    number: '10',
    neighborhood: 'Centro',
    city: 'Rio de Janeiro',
    state: 'rj',
  },
  paymentMethod: 'PIX',
};

describe('createOrderSchema', () => {
  it('aceita um pedido válido', () => {
    expect(createOrderSchema.safeParse(validOrder).success).toBe(true);
  });

  it('normaliza CEP e UF', () => {
    const result = createOrderSchema.parse(validOrder);

    expect(result.shippingAddress.cep).toBe('20000000');
    expect(result.shippingAddress.state).toBe('RJ');
  });

  it('rejeita identificadores legados que não sejam ObjectId', () => {
    const result = createOrderSchema.safeParse({
      ...validOrder,
      items: [{ productId: 'agro-013', quantity: 1 }],
    });

    expect(result.success).toBe(false);
  });

  it('rejeita pedido sem itens', () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        items: [],
      }).success,
    ).toBe(false);
  });

  it('rejeita quantidade fracionada ou fora do limite', () => {
    for (const quantity of [0, 1.5, 100]) {
      expect(
        createOrderSchema.safeParse({
          ...validOrder,
          items: [{ productId: '665f1a2b3c4d5e6f7a8b9c0d', quantity }],
        }).success,
      ).toBe(false);
    }
  });

  it('rejeita produtos repetidos', () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        items: [
          { productId: '665f1a2b3c4d5e6f7a8b9c0d', quantity: 1 },
          { productId: '665f1a2b3c4d5e6f7a8b9c0d', quantity: 2 },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejeita preços enviados pelo cliente', () => {
    const result = createOrderSchema.safeParse({
      ...validOrder,
      items: [
        {
          productId: '665f1a2b3c4d5e6f7a8b9c0d',
          quantity: 2,
          unitPriceCents: 1,
        },
      ],
    });

    expect(result.success).toBe(false);
  });

  it('rejeita totais enviados pelo cliente', () => {
    const result = createOrderSchema.safeParse({
      ...validOrder,
      subtotalCents: 1,
      shippingCents: 0,
      totalCents: 1,
      discountCents: 0,
    });

    expect(result.success).toBe(false);
  });

  it('rejeita endereço com propriedades não previstas', () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        shippingAddress: {
          ...validOrder.shippingAddress,
          id: 'endereco-123',
        },
      }).success,
    ).toBe(false);
  });

  it('aceita a opção de entrega expressa', () => {
    const result = createOrderSchema.safeParse({
      ...validOrder,
      shippingOption: 'express',
    });

    expect(result.success).toBe(true);
  });

  it('rejeita modalidade de entrega desconhecida', () => {
    const result = createOrderSchema.safeParse({
      ...validOrder,
      shippingOption: 'overnight',
    });

    expect(result.success).toBe(false);
  });

  it('rejeita pagamento inválido', () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        paymentMethod: 'DINHEIRO',
      }).success,
    ).toBe(false);
  });

  it('normaliza o código de cupom', () => {
    const result = createOrderSchema.parse({
      ...validOrder,
      couponCode: ' agro20-20261213 ',
    });

    expect(result.couponCode).toBe('AGRO20-20261213');
  });

  it('rejeita código de cupom com formato inválido', () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        couponCode: 'AGRO20-2026-12-13',
      }).success,
    ).toBe(false);
  });
});
