import { listAdminOrdersQuerySchema } from './list-admin-orders.dto.js';

describe('listAdminOrdersQuerySchema', () => {
  it('aplica os valores padrão quando nenhum parâmetro é informado', () => {
    const result = listAdminOrdersQuerySchema.parse({});

    expect(result).toEqual({
      page: 1,
      limit: 20,
    });
  });

  it('converte parâmetros numéricos e aceita filtro de status', () => {
    const result = listAdminOrdersQuerySchema.parse({
      page: '2',
      limit: '50',
      status: 'PENDING',
    });

    expect(result).toEqual({
      page: 2,
      limit: 50,
      status: 'PENDING',
    });
  });

  it('aceita todos os status definidos no schema de pedidos', () => {
    const statuses = [
      'PENDING',
      'CONFIRMED',
      'CANCELLED',
      'SHIPPED',
      'DELIVERED',
    ];

    for (const status of statuses) {
      expect(
        listAdminOrdersQuerySchema.safeParse({ status }).success,
      ).toBe(true);
    }
  });

  it('rejeita status inexistente', () => {
    const result = listAdminOrdersQuerySchema.safeParse({
      status: 'PROCESSING',
    });

    expect(result.success).toBe(false);
  });

  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: 'abc' },
    { limit: '0' },
    { limit: '101' },
    { limit: '2.5' },
    { limit: 'abc' },
  ])('rejeita parâmetros de paginação inválidos: %o', (query) => {
    expect(listAdminOrdersQuerySchema.safeParse(query).success).toBe(false);
  });

  it('aceita o limite máximo de 100 pedidos por página', () => {
    const result = listAdminOrdersQuerySchema.safeParse({
      limit: '100',
    });

    expect(result.success).toBe(true);
  });
});
