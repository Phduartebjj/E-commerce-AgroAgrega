import { BadRequestException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

const userId = '665f12345678901234567890';
const addressId = '665f12345678901234567891';
const addressesPath = '/api/v1/users/me/addresses';
const addressInput = {
  fullName: 'Cliente',
  cep: '12345-678',
  address: 'Rua A',
  number: '10',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'sp',
};

describe('UsersController addresses HTTP routes', () => {
  let app: INestApplication;
  let token: string;
  const usersService = {
    listAddresses: vi.fn(),
    createAddress: vi.fn(),
    updateAddress: vi.fn(),
    deleteAddress: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: 'test-secret-for-address-routes' }),
      ],
      controllers: [UsersController],
      providers: [
        JwtAuthGuard,
        { provide: UsersService, useValue: usersService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    token = moduleRef.get(JwtService).sign({
      sub: userId,
      email: 'cliente@example.com',
      role: 'USER',
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires a JWT and lists addresses for the token user', async () => {
    usersService.listAddresses.mockResolvedValue([]);

    await request(app.getHttpServer()).get(addressesPath).expect(401);

    await request(app.getHttpServer())
      .get(addressesPath)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(usersService.listAddresses).toHaveBeenCalledWith(userId);
  });

  it('creates an address and passes the normalized CEP from Zod', async () => {
    usersService.createAddress.mockResolvedValue({
      id: addressId,
      ...addressInput,
      cep: '12345678',
      state: 'SP',
    });

    await request(app.getHttpServer())
      .post(addressesPath)
      .set('Authorization', `Bearer ${token}`)
      .send(addressInput)
      .expect(201);

    expect(usersService.createAddress).toHaveBeenCalledWith(userId, {
      ...addressInput,
      cep: '12345678',
      state: 'SP',
    });
  });

  it('rejects invalid CEP before calling the create service', async () => {
    await request(app.getHttpServer())
      .post(addressesPath)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...addressInput, cep: '1234-678' })
      .expect(400);

    expect(usersService.createAddress).not.toHaveBeenCalled();
  });

  it('updates an address with PATCH', async () => {
    usersService.updateAddress.mockResolvedValue({
      id: addressId,
      ...addressInput,
      city: 'Campinas',
    });

    await request(app.getHttpServer())
      .patch(`${addressesPath}/${addressId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ city: 'Campinas' })
      .expect(200);

    expect(usersService.updateAddress).toHaveBeenCalledWith(userId, addressId, {
      city: 'Campinas',
    });
  });

  it('deletes an address', async () => {
    usersService.deleteAddress.mockResolvedValue({ id: addressId });

    await request(app.getHttpServer())
      .delete(`${addressesPath}/${addressId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(usersService.deleteAddress).toHaveBeenCalledWith(userId, addressId);
  });

  it('returns the limit error from the service when a sixth address is attempted', async () => {
    usersService.createAddress.mockRejectedValue(
      new BadRequestException({
        code: 'ADDRESS_LIMIT_REACHED',
        message: 'Máximo de 5 endereços permitidos.',
      }),
    );

    const response = await request(app.getHttpServer())
      .post(addressesPath)
      .set('Authorization', `Bearer ${token}`)
      .send(addressInput)
      .expect(400);

    expect(response.body.code).toBe('ADDRESS_LIMIT_REACHED');
  });
});
