import { createProductSchema } from './create-product.dto.js';
import { updateProductSchema } from './update-product.dto.js';

const validProduct = {
  title: 'Sementes de milho',
  description: 'Sementes selecionadas para plantio de milho.',
  priceCents: 18990,
  category: 'Insumos',
};

describe('product DTOs', () => {
  it('applies the project stock default when creating a product', () => {
    const result = createProductSchema.safeParse(validProduct);

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.stock).toBe(50);
  });

  it('rejects invalid prices and categories', () => {
    expect(
      createProductSchema.safeParse({
        ...validProduct,
        priceCents: 189.9,
      }).success,
    ).toBe(false);
    expect(
      createProductSchema.safeParse({
        ...validProduct,
        category: 'Brinquedos',
      }).success,
    ).toBe(false);
  });

  it('does not allow clients to set server-owned product fields', () => {
    expect(
      createProductSchema.safeParse({
        ...validProduct,
        sellerId: '507f1f77bcf86cd799439011',
      }).success,
    ).toBe(false);
  });

  it('requires at least one valid field when updating', () => {
    expect(updateProductSchema.safeParse({}).success).toBe(false);
    expect(updateProductSchema.safeParse({ priceCents: 0 }).success).toBe(
      false,
    );
    expect(updateProductSchema.safeParse({ priceCents: 19990 }).success).toBe(
      true,
    );
  });
});
