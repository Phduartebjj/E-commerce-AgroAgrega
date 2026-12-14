import { shippingQuoteSchema } from './shipping-quote.dto.js';

const validQuote = {
  productId: '665f1a2b3c4d5e6f7a8b9c0d',
  quantity: 2,
  destinationCep: '21060-903',
};

describe('shippingQuoteSchema', () => {
  it('aceita uma cotação válida', () => {
    expect(shippingQuoteSchema.safeParse(validQuote).success).toBe(true);
  });

  it('normaliza o CEP formatado', () => {
    const result = shippingQuoteSchema.parse(validQuote);

    expect(result.destinationCep).toBe('21060903');
  });

  it('aceita CEP sem formatação', () => {
    const result = shippingQuoteSchema.safeParse({
      ...validQuote,
      destinationCep: '21060903',
    });

    expect(result.success).toBe(true);
  });

  it('rejeita ObjectId inválido', () => {
    const result = shippingQuoteSchema.safeParse({
      ...validQuote,
      productId: 'agro-013',
    });

    expect(result.success).toBe(false);
  });

  it.each([0, 1.5, 101])('rejeita quantidade inválida: %s', (quantity) => {
    const result = shippingQuoteSchema.safeParse({
      ...validQuote,
      quantity,
    });

    expect(result.success).toBe(false);
  });

  it.each(['123', '1234567', '123456789', 'abcde-fgh'])(
    'rejeita CEP inválido: %s',
    (destinationCep) => {
      const result = shippingQuoteSchema.safeParse({
        ...validQuote,
        destinationCep,
      });

      expect(result.success).toBe(false);
    },
  );

  it('rejeita preço enviado pelo cliente', () => {
    const result = shippingQuoteSchema.safeParse({
      ...validQuote,
      priceCents: 1,
    });

    expect(result.success).toBe(false);
  });

  it('rejeita propriedades não previstas', () => {
    const result = shippingQuoteSchema.safeParse({
      ...validQuote,
      originCep: '20211060',
    });

    expect(result.success).toBe(false);
  });
});
