import { model } from 'mongoose';
import { User, UserSchema } from './user.schema.js';

const UserModel = model(User.name, UserSchema);

const validUser = new UserModel({
  name: 'Lorran',
  email: 'lorran@example.com',
  role: 'USER',
});
const invalidUserRole = new UserModel({
  name: 'Pedro',
  email: 'pedro@example.com',
  role: 'HACKER',
});
const invalidUserEmail = new UserModel({
  name: 'Pedro',
  email: 'pedroexample.com',
  role: 'USER',
});
const NoRoleUser = new UserModel({ name: 'Pedro', email: 'pedro@example.com' });
const NoEmailUser = new UserModel({ name: 'Pedro' });
const NoNameUser = new UserModel({ email: 'pedro@gmail.com' });

describe('User Schema', () => {
  it('não aceita um usuário inválido', () => {
    const doc = new UserModel(invalidUserRole);
    expect(doc.validateSync()).toBeDefined();
  });

  it('Usuário deve começar por padrão com role USER', () => {
    const doc = new UserModel(NoRoleUser);
    expect(doc.role).toBe('USER');
  });
  it('não aceita um usuário sem nome', () => {
    const doc = new UserModel(NoNameUser);
    expect(doc.validateSync()).toBeDefined();
  });
  it('não aceita um usuário sem email', () => {
    const doc = new UserModel(NoEmailUser);
    expect(doc.validateSync()).toBeDefined();
  });
  it('não aceita um usuário com email inválido', () => {
    const doc = new UserModel(invalidUserEmail);
    expect(doc.validateSync()).toBeDefined();
  });
  it('aceita um usuário com email válido', () => {
    const doc = new UserModel(validUser);
    expect(doc.validateSync()).toBeUndefined();
  });
  it('aceita usuário sem passwordHash, por conta Google', () => {
    const doc = new UserModel(validUser);
    expect(doc.validateSync()).toBeUndefined();
  });
});
describe('Format fields', () => {
  it('email deve ser armazenado em minúsculo', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'LORRAN@example.com',
      role: 'USER',
    });
    expect(doc.email).toBe('lorran@example.com');
  });
  it('não pode aceitar outros avatares além dos pré definidos', () => {
    const doc = new UserModel({
      avatarPreset: 'dragon',
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
    });
    expect(doc.validateSync()?.errors.avatarPreset).toBeDefined();
  });

  it('não pode aceitar imagens fora do formato base64', () => {
    const doc = new UserModel({
      avatarPhoto: 'data:image/png;base64,abc,',
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
    });
    expect(doc.validateSync()?.errors.avatarPhoto).toBeDefined();
  });

  it('não pode aceitar imagens maiores que 200kb', () => {
    const imageBytes = Buffer.alloc(200 * 1024 + 1);
    imageBytes.set([0xff, 0xd8, 0xff]);
    const largeImage = `data:image/jpeg;base64,${imageBytes.toString('base64')}`;
    const doc = new UserModel({
      avatarPhoto: largeImage,
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
    });
    expect(doc.validateSync()?.errors.avatarPhoto).toBeDefined();
  });
});

describe('Address validation', () => {
  it('cep sem hifen deve ser aceito', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
      addresses: [
        {
          fullName: 'Casa',
          cep: '12345678',
          address: 'Casa 2',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
      ],
    });
    expect(doc.validateSync()).toBeUndefined();
  });
  it('cep com hifen deve ser rejeitado', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
      addresses: [
        {
          fullName: 'Casa',
          cep: '12345-678',
          address: 'Casa 2',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'sp',
        },
      ],
    });
    expect(doc.validateSync()).toBeDefined();
  });
  it('estado tem que ficar em maiúsculo', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
      addresses: [
        {
          fullName: 'Casa',
          cep: '12345678',
          address: 'Casa 2',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'sp',
        },
      ],
    });
    expect(doc.addresses?.[0].state).toBe('SP');
  });
  it('não pode aceitar mais de 5 endereços', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
      addresses: [
        {
          fullName: 'Casa 1',
          cep: '12345678',
          address: 'Casa 1',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 2',
          cep: '12345678',
          address: 'Casa 2',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 3',
          cep: '12345678',
          address: 'Casa 3',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 4',
          cep: '12345678',
          address: 'Casa 4',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 5',
          cep: '12345678',
          address: 'Casa 5',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 6',
          cep: '12345678',
          address: 'Casa 6',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
      ],
    });
    expect(doc.validateSync()).toBeDefined();
  });
  it('tem que aceitar até 5 endereços', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
      addresses: [
        {
          fullName: 'Casa 1',
          cep: '12345678',
          address: 'Casa 1',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 2',
          cep: '12345678',
          address: 'Casa 2',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 3',
          cep: '12345678',
          address: 'Casa 3',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 4',
          cep: '12345678',
          address: 'Casa 4',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
        {
          fullName: 'Casa 5',
          cep: '12345678',
          address: 'Casa 5',
          number: '123',
          neighborhood: 'Bairro A',
          city: 'Cidade A',
          state: 'SP',
        },
      ],
    });
    expect(doc.validateSync()).toBeUndefined();
  });
});
describe('Defaults validation', () => {
  it('avatarPreset deve ser definido como "farmer" por padrão', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
    });
    expect(doc.avatarPreset).toBe('farmer');
  });
  it('ordersNotification e promotionsNotification devem ser definidos como true por padrão', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
    });
    expect(doc.notificationPreferences?.ordersNotification).toEqual(true);
    expect(doc.notificationPreferences?.promotionsNotification).toEqual(true);
  });
  it('agroPlus deve ser definido como false por padrão', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      role: 'USER',
    });
    expect(doc.agroPlus?.active).toBe(false);
  });
});
describe('Password reset validation', () => {
  it('aceita passwordReset com tokenHash e expiresAt válidos', () => {
    const expiresAt = new Date('2026-12-12T15:00:00.000Z');
    const tokenHash = 'a'.repeat(64);

    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      passwordReset: {
        tokenHash,
        expiresAt,
      },
    });

    expect(doc.validateSync()).toBeUndefined();
    expect(doc.passwordReset?.tokenHash).toBe(tokenHash);
    expect(doc.passwordReset?.expiresAt).toEqual(expiresAt);
  });

  it('não seleciona passwordReset automaticamente', () => {
    expect(UserSchema.path('passwordReset')?.options.select).toBe(false);
  });

  it('exige tokenHash e expiresAt quando passwordReset é informado', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
      passwordReset: {},
    });

    const validationError = doc.validateSync();

    expect(validationError?.errors['passwordReset.tokenHash']).toBeDefined();

    expect(validationError?.errors['passwordReset.expiresAt']).toBeDefined();
  });

  it('continua aceitando usuários sem passwordReset', () => {
    const doc = new UserModel({
      name: 'Lorran',
      email: 'lorran@example.com',
    });

    expect(doc.validateSync()).toBeUndefined();
    expect(doc.passwordReset).toBeUndefined();
  });
});
