import { model, Types } from 'mongoose';
import { Review, ReviewSchema } from './review.schema.js';

const ReviewModel = model(Review.name, ReviewSchema);

const validReview = {
  productId: new Types.ObjectId(),
  userId: new Types.ObjectId(),
  authorName: 'Maria Silva',
  stars: 5,
  text: 'Sensor muito bom, instalação fácil.',
};

const makeReview = (overrides: Record<string, unknown> = {}) =>
  new ReviewModel({ ...validReview, ...overrides });

const getErrors = async (overrides: Record<string, unknown>) => {
  const err = await makeReview(overrides)
    .validate()
    .catch((e) => e);
  return err?.errors;
};

describe('ReviewSchema', () => {
  it('aceita uma avaliação válida', async () => {
    await expect(makeReview().validate()).resolves.toBeUndefined();
  });

  it('recusa sem productId', async () => {
    const errors = await getErrors({ productId: undefined });
    expect(errors?.productId).toBeDefined();
  });

  it('recusa sem authorName', async () => {
    const errors = await getErrors({ authorName: undefined });
    expect(errors?.authorName).toBeDefined();
  });

  it('recusa 0 estrelas', async () => {
    const errors = await getErrors({ stars: 0 });
    expect(errors?.stars).toBeDefined();
  });

  it('recusa 6 estrelas', async () => {
    const errors = await getErrors({ stars: 6 });
    expect(errors?.stars).toBeDefined();
  });

  it('recusa estrela quebrada (4.5)', async () => {
    const errors = await getErrors({ stars: 4.5 });
    expect(errors?.stars).toBeDefined();
  });

  it('recusa texto com menos de 10 caracteres', async () => {
    const errors = await getErrors({ text: 'Bom' });
    expect(errors?.text).toBeDefined();
  });

  it('recusa texto com mais de 1000 caracteres', async () => {
    const errors = await getErrors({ text: 'a'.repeat(1001) });
    expect(errors?.text).toBeDefined();
  });

  it('tira espaços das pontas do texto', () => {
    expect(makeReview({ text: '  Muito bom mesmo  ' }).text).toBe(
      'Muito bom mesmo',
    );
  });

  it('tem índice único de productId + userId (uma avaliação por pessoa)', () => {
    const unique = ReviewSchema.indexes().find(
      ([fields]) => 'productId' in fields && 'userId' in fields,
    );
    expect(unique?.[1]).toMatchObject({ unique: true });
  });
});
