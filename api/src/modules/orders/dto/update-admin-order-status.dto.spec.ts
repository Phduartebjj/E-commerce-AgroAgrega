import { updateAdminOrderStatusSchema } from './update-admin-order-status.dto.js';

describe('updateAdminOrderStatusSchema', () => {
  it.each([
    'PENDING',
    'CONFIRMED',
    'CANCELLED',
    'SHIPPED',
    'DELIVERED',
  ])('aceita o status %s', (status) => {
    expect(
      updateAdminOrderStatusSchema.safeParse({ status }).success,
    ).toBe(true);
  });

  it('rejeita status fora do enum', () => {
    expect(
      updateAdminOrderStatusSchema.safeParse({ status: 'PROCESSING' }).success,
    ).toBe(false);
  });

  it('rejeita corpo sem status', () => {
    expect(updateAdminOrderStatusSchema.safeParse({}).success).toBe(false);
  });
});
