import { createAddressSchema, updateAddressSchema } from './address.dto.js';

const address = {
  fullName: 'Cliente',
  cep: '12345678',
  address: 'Rua A',
  number: '10',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'sp',
};

describe('address DTO schemas', () => {
  it.each(['12345678', '12345-678'])(
    'accepts an 8-digit CEP with or without a hyphen: %s',
    (cep) => {
      expect(createAddressSchema.parse({ ...address, cep }).cep).toBe(
        '12345678',
      );
    },
  );

  it.each(['1234-678', '123456789', '1234a678'])(
    'rejects malformed CEP %s',
    (cep) => {
      expect(createAddressSchema.safeParse({ ...address, cep }).success).toBe(
        false,
      );
    },
  );

  it('normalizes the state and rejects an empty partial update', () => {
    expect(createAddressSchema.parse(address).state).toBe('SP');
    expect(updateAddressSchema.safeParse({}).success).toBe(false);
  });
});
