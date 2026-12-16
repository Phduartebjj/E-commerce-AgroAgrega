import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Types, type Connection, type Model } from 'mongoose';
import { vi } from 'vitest';

import type { CepLookupService } from '../../common/services/cep-lookup.service.js';
import type { User } from '../users/schemas/user.schema.js';
import type { Product } from '../products/schemas/product.schema.js';
import { CouponsService } from '../coupons/coupons.service.js';
import type { Cart } from '../carts/schemas/cart.schema.js';
import type { Coupon } from '../coupons/schemas/coupon.schema.js';
import type { Order } from './schemas/order.schema.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';
import type { ShippingCalculatorService } from './services/shipping-calculator.service.js';

import { OrdersService } from './orders.service.js';

const userId = new Types.ObjectId();
const productObjectId = new Types.ObjectId();
const sellerId = new Types.ObjectId();

const destination = {
  cep: '20000000',
  city: 'Rio de Janeiro',
  state: 'RJ',
};

const validDto: CreateOrderDto = {
  items: [{ productId: productObjectId.toString(), quantity: 2 }],
  shippingAddress: {
    fullName: 'Maria Silva',
    cep: '20000000',
    address: 'Rua A',
    number: '10',
    neighborhood: 'Centro',
    city: 'Rio de Janeiro',
    state: 'RJ',
  },
  paymentMethod: 'PIX',
};

function getSaoPauloDateKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const part = (type: string) =>
    parts.find((item) => item.type === type)!.value;

  return `${part('year')}${part('month')}${part('day')}`;
}

function makeHarness(
  options: {
    products?: Record<string, unknown>[];
    stock?: number;
    agroPlusActive?: boolean;
    coupon?: Record<string, unknown> | null;
    shippingCents?: number;
    quoteProduct?: Record<string, unknown> | null;
    createOrderError?: Error;
    updateModifiedCounts?: number[];
    orders?: Record<string, unknown>[];
    orderTotal?: number;
    order?: Record<string, unknown> | null;
    updatedOrder?: Record<string, unknown> | null;
  } = {},
) {
  const product = {
    _id: productObjectId,
    title: 'Sensor de Umidade do Solo',
    category: 'Agricultura de Precisão',
    priceCents: 39990,
    sellerId,
    images: ['sensor.webp'],
    originCep: '20211060',
    active: true,
    stock: options.stock ?? 10,
  };

  const products = options.products ?? [product];

  const quoteProduct =
    options.quoteProduct === undefined ? product : options.quoteProduct;

  const quoteProductExec = vi.fn().mockResolvedValue(quoteProduct);

  const quoteProductQuery = {
    exec: quoteProductExec,
  };

  const user = {
    _id: userId,
    agroPlus: { active: options.agroPlusActive ?? true },
  };

  const userExec = vi.fn().mockResolvedValue(user);
  const productsExec = vi.fn().mockResolvedValue(products);
  const couponExec = vi
    .fn()
    .mockResolvedValue(options.coupon === undefined ? null : options.coupon);

  const userQuery = {
    session: vi.fn().mockReturnThis(),
    exec: userExec,
  };

  const productsQuery = {
    session: vi.fn().mockReturnThis(),
    exec: productsExec,
  };

  const couponQuery = {
    session: vi.fn().mockReturnThis(),
    exec: couponExec,
  };

  const updateExec = vi.fn().mockResolvedValue({ modifiedCount: 1 });

  for (const modifiedCount of options.updateModifiedCounts ?? []) {
    updateExec.mockResolvedValueOnce({ modifiedCount });
  }

  const updateQuery = {
    session: vi.fn().mockReturnThis(),
    exec: updateExec,
  };

  const orderFindExec = vi.fn().mockResolvedValue(options.orders ?? []);
  const orderFindQuery = {
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    exec: orderFindExec,
  };

  const orderCountExec = vi
    .fn()
    .mockResolvedValue(options.orderTotal ?? options.orders?.length ?? 0);
  const orderCountDocuments = vi.fn().mockReturnValue({
    exec: orderCountExec,
  });

  let orderFindOneFilter: Record<string, unknown> = {};

  const orderFindOneExec = vi.fn().mockImplementation(async () => {
    const order = options.order ?? null;

    if (!order) return null;

    const matchesFilter = Object.entries(orderFindOneFilter).every(
      ([field, expected]) => String(order[field]) === String(expected),
    );

    return matchesFilter ? order : null;
  });

  const orderFindOneQuery = {
    session: vi.fn().mockReturnThis(),
    exec: orderFindOneExec,
  };

  const orderFindOneAndUpdateExec = vi
    .fn()
    .mockResolvedValue(options.updatedOrder ?? null);
  const orderFindOneAndUpdateQuery = {
    session: vi.fn().mockReturnThis(),
    exec: orderFindOneAndUpdateExec,
  };

  const orderCreate = vi.fn(
    async (documents: Array<Record<string, unknown>>) => {
      if (options.createOrderError) {
        throw options.createOrderError;
      }

      return [
        {
          ...documents[0],
          _id: new Types.ObjectId(),
        },
      ];
    },
  );

  const abortTransaction = vi.fn().mockResolvedValue(undefined);
  const endSession = vi.fn().mockResolvedValue(undefined);

  // Simula o comportamento do withTransaction:
  // quando o callback falha, a transação é abortada.
  const withTransaction = vi.fn(async (callback: () => Promise<unknown>) => {
    try {
      return await callback();
    } catch (error) {
      await abortTransaction();
      throw error;
    }
  });

  const session = {
    withTransaction,
    endSession,
  };

  const connection = {
    startSession: vi.fn().mockResolvedValue(session),
  };

  const orderModel = {
    create: orderCreate,
    find: vi.fn().mockReturnValue(orderFindQuery),
    countDocuments: orderCountDocuments,
    findOne: vi.fn((filter: Record<string, unknown>) => {
      orderFindOneFilter = filter;
      return orderFindOneQuery;
    }),
    findOneAndUpdate: vi.fn().mockReturnValue(orderFindOneAndUpdateQuery),
  };

  const productModel = {
    find: vi.fn().mockReturnValue(productsQuery),
    findOne: vi.fn().mockReturnValue(quoteProductQuery),
    updateOne: vi.fn().mockReturnValue(updateQuery),
  };

  const couponModel = {
    findOne: vi.fn().mockReturnValue(couponQuery),
  };

  const userModel = {
    exists: vi.fn().mockReturnValue({
      session: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(options.agroPlusActive === false ? null : { _id: userId }),
    }),
    findById: vi.fn().mockReturnValue(userQuery),
  };

  const cepLookupService = {
    findByCep: vi.fn().mockResolvedValue(destination),
  };

  const calculatedOptions = [
    {
      id: 'economic',
      carrier: 'AgroAgrega',
      service: 'Entrega econômica',
      priceCents: options.shippingCents ?? 2000,
      deliveryDays: { min: 2, max: 4 },
    },
    {
      id: 'express',
      carrier: 'AgroAgrega',
      service: 'Entrega expressa',
      priceCents: 4190,
      deliveryDays: { min: 1, max: 2 },
    },
  ];

  const shippingCalculator = {
    calculateEconomicShipping: vi
      .fn()
      .mockReturnValue(options.shippingCents ?? 2000),
    calculateShippingOptions: vi.fn().mockReturnValue(calculatedOptions),
  };

  const service = new OrdersService(
    orderModel as unknown as Model<Order>,
    productModel as unknown as Model<Product>,
    new CouponsService(
      couponModel as unknown as Model<Coupon>,
      userModel as unknown as Model<User>,
      {} as Model<Cart>,
    ),
    userModel as unknown as Model<User>,
    cepLookupService as unknown as CepLookupService,
    shippingCalculator as unknown as ShippingCalculatorService,
    connection as unknown as Connection,
  );

  return {
    service,
    orderModel,
    orderCreate,
    orderFindQuery,
    orderFindExec,
    orderCountDocuments,
    orderCountExec,
    orderFindOneQuery,
    orderFindOneExec,
    orderFindOneAndUpdateQuery,
    orderFindOneAndUpdateExec,
    productModel,
    couponModel,
    userModel,
    cepLookupService,
    shippingCalculator,
    connection,
    session,
    withTransaction,
    abortTransaction,
    endSession,
    userQuery,
    productsQuery,
    quoteProductExec,
    calculatedOptions,
    couponQuery,
    updateQuery,
    updateExec,
    product,
  };
}

describe('OrdersService', () => {
  describe('quoteShipping', () => {
    const quoteDto = {
      productId: productObjectId.toString(),
      quantity: 2,
      destinationCep: '20000000',
    };

    it('calcula a cotação usando os dados do produto no banco', async () => {
      const {
        service,
        productModel,
        quoteProductExec,
        cepLookupService,
        shippingCalculator,
        connection,
        calculatedOptions,
        product,
      } = makeHarness();

      const result = await service.quoteShipping(quoteDto);

      expect(productModel.findOne).toHaveBeenCalledWith({
        _id: quoteDto.productId,
        active: true,
      });

      expect(quoteProductExec).toHaveBeenCalledTimes(1);

      expect(cepLookupService.findByCep).toHaveBeenCalledWith(
        quoteDto.destinationCep,
      );

      expect(shippingCalculator.calculateShippingOptions).toHaveBeenCalledWith(
        {
          title: product.title,
          category: product.category,
          priceCents: product.priceCents,
          originCep: product.originCep,
        },
        quoteDto.quantity,
        destination,
      );

      expect(result).toEqual({
        productId: productObjectId.toString(),
        quantity: 2,
        destinationPostalCode: '20000000',
        destinationLabel: 'Rio de Janeiro – RJ',
        originPostalCode: '20211060',
        simulated: true,
        packageEstimated: true,
        options: calculatedOptions,
      });

      expect(connection.startSession).not.toHaveBeenCalled();
    });

    it('rejeita produto inexistente antes de consultar o CEP', async () => {
      const { service, cepLookupService, shippingCalculator, orderModel } =
        makeHarness({ quoteProduct: null });

      await expect(service.quoteShipping(quoteDto)).rejects.toThrow(
        NotFoundException,
      );

      expect(cepLookupService.findByCep).not.toHaveBeenCalled();
      expect(
        shippingCalculator.calculateShippingOptions,
      ).not.toHaveBeenCalled();
      expect(orderModel.create).not.toHaveBeenCalled();
    });
  });

  it('cria pedido usando preço do banco e recalcula o desconto Pix', async () => {
    const {
      service,
      orderCreate,
      productModel,
      session,
      withTransaction,
      connection,
      userQuery,
      productsQuery,
      updateQuery,
    } = makeHarness();
    await service.createOrder(userId.toString(), validDto);
    const payload = orderCreate.mock.calls[0][0][0] as any;
    expect(payload.subtotalCents).toBe(79980);
    expect(payload.discountCents).toBe(7998);
    expect(payload.shippingCents).toBe(2000);
    expect(payload.shippingOption).toBe('economic');
    expect(payload.totalCents).toBe(73982);
    expect(payload.items[0]).toEqual(
      expect.objectContaining({
        productId: productObjectId,
        sellerId,
        unitPriceCents: 39990,
        quantity: 2,
        subtotalCents: 79980,
      }),
    );
    expect(productModel.find).toHaveBeenCalledWith({
      _id: { $in: [productObjectId.toString()] },
      active: true,
    });
    expect(productModel.updateOne).toHaveBeenCalledWith(
      {
        _id: productObjectId,
        active: true,
        stock: { $gte: 2 },
      },
      { $inc: { stock: -2 } },
    );
    expect(connection.startSession).toHaveBeenCalledTimes(1);
    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(withTransaction).toHaveBeenCalledWith(expect.any(Function), {
      readPreference: 'primary',
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
    expect(userQuery.session).toHaveBeenCalledWith(session);
    expect(productsQuery.session).toHaveBeenCalledWith(session);
    expect(updateQuery.session).toHaveBeenCalledWith(session);
    expect(orderCreate).toHaveBeenCalledWith(
      [expect.objectContaining({ totalCents: 73982 })],
      { session },
    );
    expect(connection.startSession).toHaveBeenCalledTimes(1);
  });

  it('usa o frete expresso selecionado e recalcula o total no servidor', async () => {
    const { service, orderCreate, shippingCalculator } = makeHarness();

    await service.createOrder(userId.toString(), {
      ...validDto,
      shippingOption: 'express',
    });

    const payload = orderCreate.mock.calls[0][0][0] as any;

    expect(shippingCalculator.calculateShippingOptions).toHaveBeenCalledTimes(1);
    expect(payload.shippingCents).toBe(4190);
    expect(payload.shippingOption).toBe('express');
    expect(payload.totalCents).toBe(76172);
  });

  it('não aplica desconto Pix em pagamento por boleto', async () => {
    const { service, orderCreate } = makeHarness();
    await service.createOrder(userId.toString(), {
      ...validDto,
      paymentMethod: 'BOLETO',
    });
    const payload = orderCreate.mock.calls[0][0][0] as any;
    expect(payload.discountCents).toBe(0);
    expect(payload.totalCents).toBe(81980);
  });

  it('não aplica desconto Pix antes da escolha de meio no Checkout Pro', async () => {
    const { service, orderCreate } = makeHarness();
    await service.createOrder(userId.toString(), { ...validDto, paymentMethod: 'MERCADO_PAGO' });
    expect(orderCreate.mock.calls[0][0][0].discountCents).toBe(0);
  });

  it('rejeita produto inexistente ou inativo', async () => {
    const { service, orderCreate, productModel, abortTransaction } =
      makeHarness({
        products: [],
      });
    await expect(
      service.createOrder(userId.toString(), validDto),
    ).rejects.toThrow(NotFoundException);
    expect(productModel.updateOne).not.toHaveBeenCalled();
    expect(orderCreate).not.toHaveBeenCalled();
    expect(abortTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejeita estoque insuficiente antes da reserva', async () => {
    const { service, productModel, orderCreate, updateExec } = makeHarness({
      stock: 1,
    });
    await expect(
      service.createOrder(userId.toString(), validDto),
    ).rejects.toThrow(ConflictException);
    expect(productModel.updateOne).not.toHaveBeenCalled();
    expect(orderCreate).not.toHaveBeenCalled();
    expect(updateExec).not.toHaveBeenCalled();
  });

  it('rejeita reserva quando o estoque muda concorrentemente', async () => {
    const { service, orderCreate, updateExec, abortTransaction } = makeHarness({
      updateModifiedCounts: [0],
    });
    await expect(
      service.createOrder(userId.toString(), validDto),
    ).rejects.toThrow(ConflictException);
    expect(updateExec).toHaveBeenCalledTimes(1);
    expect(orderCreate).not.toHaveBeenCalled();
    expect(abortTransaction).toHaveBeenCalledTimes(1);
  });

  it('aborta a transação se uma reserva posterior falhar', async () => {
    const secondProductId = new Types.ObjectId();
    const secondProduct = {
      _id: secondProductId,
      title: 'Produto de Teste',
      category: 'Agricultura',
      priceCents: 20000,
      sellerId,
      images: ['produto.webp'],
      originCep: '20211060',
      active: true,
      stock: 10,
    };
    const { service, orderCreate, productModel, updateExec, abortTransaction } =
      makeHarness({
        products: [
          {
            _id: productObjectId,
            title: 'Sensor de Umidade do Solo',
            category: 'Agricultura de Precisão',
            priceCents: 39990,
            sellerId,
            images: ['sensor.webp'],
            originCep: '20211060',
            active: true,
            stock: 10,
          },
          secondProduct,
        ],
        updateModifiedCounts: [1, 0],
      });
    await expect(
      service.createOrder(userId.toString(), {
        ...validDto,
        items: [
          { productId: productObjectId.toString(), quantity: 2 },
          { productId: secondProductId.toString(), quantity: 1 },
        ],
      }),
    ).rejects.toThrow(ConflictException);
    expect(productModel.updateOne).toHaveBeenCalledTimes(2);
    expect(updateExec).toHaveBeenCalledTimes(2);
    expect(orderCreate).not.toHaveBeenCalled();
    expect(abortTransaction).toHaveBeenCalledTimes(1);
  });

  it('aplica cupom Agro Plus e desconto Pix sobre o subtotal restante', async () => {
    const coupon = {
      code: 'AGRO20',
      discountPercent: 20,
      membersOnly: true,
      active: true,
    };
    const { service, orderCreate, couponQuery, session } = makeHarness({
      coupon,
      shippingCents: 0,
    });
    await service.createOrder(userId.toString(), {
      ...validDto,
      items: [{ productId: productObjectId.toString(), quantity: 1 }],
      couponCode: `AGRO20-${getSaoPauloDateKey()}`,
    });
    const payload = orderCreate.mock.calls[0][0][0] as any;
    expect(couponQuery.session).toHaveBeenCalledWith(session);
    expect(payload.subtotalCents).toBe(39990);
    expect(payload.discountCents).toBe(11197);
    expect(payload.totalCents).toBe(28793);
  });

  it('impede uso de cupom exclusivo por quem não tem Agro Plus ativo', async () => {
    const { service, orderCreate, abortTransaction } = makeHarness({
      agroPlusActive: false,
      coupon: {
        code: 'AGRO20',
        discountPercent: 20,
        membersOnly: true,
        active: true,
      },
    });
    await expect(
      service.createOrder(userId.toString(), {
        ...validDto,
        couponCode: 'AGRO20',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(orderCreate).not.toHaveBeenCalled();
    expect(abortTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejeita cupom diário com data expirada', async () => {
    const { service, couponModel, orderCreate, abortTransaction } =
      makeHarness();
    await expect(
      service.createOrder(userId.toString(), {
        ...validDto,
        couponCode: 'AGRO20-20000101',
      }),
    ).rejects.toThrow(NotFoundException);
    expect(couponModel.findOne).not.toHaveBeenCalled();
    expect(orderCreate).not.toHaveBeenCalled();
    expect(abortTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejeita endereço cuja UF não corresponde ao CEP consultado', async () => {
    const { service, orderCreate, productModel, connection } = makeHarness();
    await expect(
      service.createOrder(userId.toString(), {
        ...validDto,
        shippingAddress: {
          ...validDto.shippingAddress,
          state: 'SP',
        },
      }),
    ).rejects.toThrow(BadRequestException);
    expect(productModel.updateOne).not.toHaveBeenCalled();
    expect(orderCreate).not.toHaveBeenCalled();
    expect(connection.startSession).not.toHaveBeenCalled();
  });

  it('delega o rollback ao MongoDB quando a criação do pedido falha', async () => {
    const creationError = new Error('Falha simulada no banco');
    const {
      service,
      productModel,
      orderCreate,
      updateExec,
      abortTransaction,
      endSession,
    } = makeHarness({
      createOrderError: creationError,
    });
    await expect(
      service.createOrder(userId.toString(), validDto),
    ).rejects.toThrow('Falha simulada no banco');
    expect(orderCreate).toHaveBeenCalledTimes(1);
    // Houve uma reserva, mas não existe compensação manual.
    expect(productModel.updateOne).toHaveBeenCalledTimes(1);
    expect(updateExec).toHaveBeenCalledTimes(1);
    // O withTransaction é responsável por abortar a operação.
    expect(abortTransaction).toHaveBeenCalledTimes(1);
    // A sessão é encerrada mesmo quando ocorre uma falha.
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  describe('consulta e cancelamento de pedidos', () => {
    describe('findAllAdminOrders', () => {
      it('filtra por status, pagina e retorna o total de pedidos', async () => {
        const orders = [
          { _id: 'pedido-1', status: 'CONFIRMED' },
          { _id: 'pedido-2', status: 'CONFIRMED' },
        ];

        const { service, orderModel, orderFindQuery, orderCountDocuments } =
          makeHarness({
            orders,
            orderTotal: 22,
          });

        const result = await service.findAllAdminOrders({
          status: 'CONFIRMED',
          page: 3,
          limit: 10,
        });

        expect(orderModel.find).toHaveBeenCalledWith({
          status: 'CONFIRMED',
        });
        expect(orderFindQuery.sort).toHaveBeenCalledWith({
          createdAt: -1,
        });
        expect(orderFindQuery.skip).toHaveBeenCalledWith(20);
        expect(orderFindQuery.limit).toHaveBeenCalledWith(10);

        expect(orderCountDocuments).toHaveBeenCalledWith({
          status: 'CONFIRMED',
        });

        expect(result).toEqual({
          items: orders,
          total: 22,
          page: 3,
          limit: 10,
        });
      });

      it('lista todos os pedidos quando não existe filtro de status', async () => {
        const { service, orderModel, orderFindQuery, orderCountDocuments } =
          makeHarness({
            orders: [],
            orderTotal: 0,
          });

        const result = await service.findAllAdminOrders({
          page: 1,
          limit: 20,
        });

        expect(orderModel.find).toHaveBeenCalledWith({});
        expect(orderFindQuery.sort).toHaveBeenCalledWith({
          createdAt: -1,
        });
        expect(orderFindQuery.skip).toHaveBeenCalledWith(0);
        expect(orderFindQuery.limit).toHaveBeenCalledWith(20);
        expect(orderCountDocuments).toHaveBeenCalledWith({});

        expect(result).toEqual({
          items: [],
          total: 0,
          page: 1,
          limit: 20,
        });
      });
    });

    describe('updateStatus', () => {
      it.each([
        ['PENDING', 'CONFIRMED'],
        ['PENDING', 'CANCELLED'],
        ['CONFIRMED', 'SHIPPED'],
        ['SHIPPED', 'DELIVERED'],
      ] as const)(
        'permite a transição %s → %s',
        async (currentStatus, nextStatus) => {
          const orderId = new Types.ObjectId().toString();
          const order = {
            _id: orderId,
            userId,
            status: currentStatus,
            items: [],
          };
          const updatedOrder = {
            ...order,
            status: nextStatus,
          };

          const {
            service,
            orderModel,
            orderFindOneQuery,
            orderFindOneAndUpdateQuery,
            connection,
            session,
            endSession,
          } = makeHarness({ order, updatedOrder });

          const result = await service.updateStatus(orderId, nextStatus);

          expect(orderModel.findOne).toHaveBeenCalledWith({
            _id: orderId,
          });
          expect(orderFindOneQuery.session).toHaveBeenCalledWith(session);
          expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
            { _id: orderId, status: currentStatus },
            { $set: { status: nextStatus } },
            { new: true },
          );
          expect(orderFindOneAndUpdateQuery.session).toHaveBeenCalledWith(
            session,
          );
          expect(connection.startSession).toHaveBeenCalledTimes(1);
          expect(result).toEqual(updatedOrder);
          expect(endSession).toHaveBeenCalledTimes(1);
        },
      );

      it.each([
        ['PENDING', 'SHIPPED'],
        ['CONFIRMED', 'DELIVERED'],
        ['SHIPPED', 'CANCELLED'],
        ['DELIVERED', 'CANCELLED'],
        ['CANCELLED', 'PENDING'],
      ] as const)(
        'rejeita a transição %s → %s com conflito',
        async (currentStatus, nextStatus) => {
          const orderId = new Types.ObjectId().toString();
          const order = {
            _id: orderId,
            userId,
            status: currentStatus,
            items: [],
          };

          const {
            service,
            orderModel,
            productModel,
            abortTransaction,
            endSession,
          } = makeHarness({ order });

          await expect(
            service.updateStatus(orderId, nextStatus),
          ).rejects.toThrow(ConflictException);

          expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
          expect(productModel.updateOne).not.toHaveBeenCalled();
          expect(abortTransaction).toHaveBeenCalledTimes(1);
          expect(endSession).toHaveBeenCalledTimes(1);
        },
      );

      it('retorna NotFound quando o pedido não existe', async () => {
        const orderId = new Types.ObjectId().toString();
        const {
          service,
          orderModel,
          productModel,
          abortTransaction,
          endSession,
        } = makeHarness({ order: null });

        await expect(
          service.updateStatus(orderId, 'CONFIRMED'),
        ).rejects.toThrow(NotFoundException);

        expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
        expect(productModel.updateOne).not.toHaveBeenCalled();
        expect(abortTransaction).toHaveBeenCalledTimes(1);
        expect(endSession).toHaveBeenCalledTimes(1);
      });

      it('cancela pedido confirmado e restaura estoque na mesma transação', async () => {
        const orderId = new Types.ObjectId().toString();
        const order = {
          _id: orderId,
          userId,
          status: 'CONFIRMED',
          items: [
            {
              productId: productObjectId,
              title: 'Sensor de Umidade do Solo',
              quantity: 2,
            },
          ],
        };
        const cancelledOrder = {
          ...order,
          status: 'CANCELLED',
        };

        const {
          service,
          orderModel,
          orderFindOneAndUpdateQuery,
          productModel,
          updateQuery,
          updateExec,
          session,
          withTransaction,
          endSession,
        } = makeHarness({
          order,
          updatedOrder: cancelledOrder,
        });

        const result = await service.updateStatus(orderId, 'CANCELLED');

        expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
          { _id: orderId, status: 'CONFIRMED' },
          { $set: { status: 'CANCELLED' } },
          { new: true },
        );
        expect(orderFindOneAndUpdateQuery.session).toHaveBeenCalledWith(
          session,
        );
        expect(productModel.updateOne).toHaveBeenCalledWith(
          { _id: productObjectId },
          { $inc: { stock: 2 } },
        );
        expect(updateQuery.session).toHaveBeenCalledWith(session);
        expect(updateExec).toHaveBeenCalledTimes(1);
        expect(withTransaction).toHaveBeenCalledWith(expect.any(Function), {
          readPreference: 'primary',
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        });
        expect(result).toEqual(cancelledOrder);
        expect(endSession).toHaveBeenCalledTimes(1);
      });

      it('trata a repetição do mesmo status como idempotente', async () => {
        const orderId = new Types.ObjectId().toString();
        const order = {
          _id: orderId,
          userId,
          status: 'CANCELLED',
          items: [
            {
              productId: productObjectId,
              title: 'Sensor',
              quantity: 2,
            },
          ],
        };

        const { service, orderModel, productModel } = makeHarness({ order });

        const result = await service.updateStatus(orderId, 'CANCELLED');

        expect(result).toEqual(order);
        expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
        expect(productModel.updateOne).not.toHaveBeenCalled();
      });
    });

    it('lista os pedidos do usuário em ordem decrescente de criação', async () => {
      const orders = [
        { _id: 'pedido-recente', userId },
        { _id: 'pedido-antigo', userId },
      ];

      const { service, orderModel, orderFindQuery } = makeHarness({ orders });

      const result = await service.findMyOrders(userId.toString());

      expect(orderModel.find).toHaveBeenCalledWith({
        userId: userId.toString(),
      });
      expect(orderFindQuery.sort).toHaveBeenCalledWith({ createdAt: -1 });
      expect(result).toEqual(orders);
    });

    it('consulta um pedido pelo ID e pelo usuário proprietário', async () => {
      const orderId = new Types.ObjectId().toString();
      const order = { _id: orderId, userId, status: 'PENDING' };

      const { service, orderModel } = makeHarness({ order });

      const result = await service.findMyOrderById(userId.toString(), orderId);

      expect(orderModel.findOne).toHaveBeenCalledWith({
        _id: orderId,
        userId: userId.toString(),
      });
      expect(result).toEqual(order);
    });

    it('retorna 404 quando usuário B tenta consultar pedido de A', async () => {
      const orderId = new Types.ObjectId().toString();
      const userAId = new Types.ObjectId();
      const userBId = new Types.ObjectId();

      const orderA = {
        _id: orderId,
        userId: userAId,
        status: 'PENDING',
        items: [],
      };

      const { service, orderModel } = makeHarness({ order: orderA });

      await expect(
        service.findMyOrderById(userBId.toString(), orderId),
      ).rejects.toThrow(NotFoundException);

      expect(orderModel.findOne).toHaveBeenCalledWith({
        _id: orderId,
        userId: userBId.toString(),
      });
    });

    it('cancela pedido pendente e restaura o estoque na mesma transação', async () => {
      const orderId = new Types.ObjectId().toString();
      const pendingOrder = {
        _id: orderId,
        userId,
        status: 'PENDING',
        items: [
          {
            productId: productObjectId,
            title: 'Sensor de Umidade do Solo',
            quantity: 2,
          },
        ],
      };
      const cancelledOrder = {
        ...pendingOrder,
        status: 'CANCELLED',
      };

      const {
        service,
        orderModel,
        orderFindOneQuery,
        orderFindOneAndUpdateQuery,
        productModel,
        updateQuery,
        updateExec,
        connection,
        session,
        withTransaction,
        endSession,
      } = makeHarness({
        order: pendingOrder,
        updatedOrder: cancelledOrder,
      });

      const result = await service.cancelOrder(userId.toString(), orderId);

      expect(orderModel.findOne).toHaveBeenCalledWith({
        _id: orderId,
        userId: userId.toString(),
      });
      expect(orderFindOneQuery.session).toHaveBeenCalledWith(session);

      expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
        {
          _id: orderId,
          userId: userId.toString(),
          status: 'PENDING',
        },
        {
          $set: { status: 'CANCELLED' },
        },
        { new: true },
      );
      expect(orderFindOneAndUpdateQuery.session).toHaveBeenCalledWith(session);

      expect(productModel.updateOne).toHaveBeenCalledWith(
        { _id: productObjectId },
        { $inc: { stock: 2 } },
      );
      expect(updateQuery.session).toHaveBeenCalledWith(session);
      expect(updateExec).toHaveBeenCalledTimes(1);

      expect(connection.startSession).toHaveBeenCalledTimes(1);
      expect(withTransaction).toHaveBeenCalledWith(expect.any(Function), {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      });
      expect(result).toEqual(cancelledOrder);
      expect(endSession).toHaveBeenCalledTimes(1);
    });

    it('retorna 404 e não altera estoque quando B tenta cancelar pedido de A', async () => {
      const orderId = new Types.ObjectId().toString();
      const userAId = new Types.ObjectId();
      const userBId = new Types.ObjectId();

      const orderA = {
        _id: orderId,
        userId: userAId,
        status: 'PENDING',
        items: [
          {
            productId: productObjectId,
            title: 'Sensor de Umidade do Solo',
            quantity: 2,
          },
        ],
      };

      const {
        service,
        orderModel,
        productModel,
        abortTransaction,
        endSession,
      } = makeHarness({ order: orderA });

      await expect(
        service.cancelOrder(userBId.toString(), orderId),
      ).rejects.toThrow(NotFoundException);

      expect(orderModel.findOne).toHaveBeenCalledWith({
        _id: orderId,
        userId: userBId.toString(),
      });

      expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(productModel.updateOne).not.toHaveBeenCalled();
      expect(abortTransaction).toHaveBeenCalledTimes(1);
      expect(endSession).toHaveBeenCalledTimes(1);
    });

    it('impede cancelamento de pedido que não esteja pendente', async () => {
      const orderId = new Types.ObjectId().toString();
      const order = {
        _id: orderId,
        userId,
        status: 'CONFIRMED',
        items: [{ productId: productObjectId, title: 'Sensor', quantity: 2 }],
      };

      const {
        service,
        orderModel,
        productModel,
        abortTransaction,
        endSession,
      } = makeHarness({ order });

      await expect(
        service.cancelOrder(userId.toString(), orderId),
      ).rejects.toThrow(ConflictException);

      expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(productModel.updateOne).not.toHaveBeenCalled();
      expect(abortTransaction).toHaveBeenCalledTimes(1);
      expect(endSession).toHaveBeenCalledTimes(1);
    });

    it('impede reposição duplicada quando a atualização concorrente falha', async () => {
      const orderId = new Types.ObjectId().toString();
      const order = {
        _id: orderId,
        userId,
        status: 'PENDING',
        items: [{ productId: productObjectId, title: 'Sensor', quantity: 2 }],
      };

      const { service, productModel, abortTransaction, endSession } =
        makeHarness({
          order,
          updatedOrder: null,
        });

      await expect(
        service.cancelOrder(userId.toString(), orderId),
      ).rejects.toThrow(ConflictException);

      expect(productModel.updateOne).not.toHaveBeenCalled();
      expect(abortTransaction).toHaveBeenCalledTimes(1);
      expect(endSession).toHaveBeenCalledTimes(1);
    });

    it('aborta o cancelamento quando não consegue restaurar o estoque', async () => {
      const orderId = new Types.ObjectId().toString();
      const order = {
        _id: orderId,
        userId,
        status: 'PENDING',
        items: [{ productId: productObjectId, title: 'Sensor', quantity: 2 }],
      };
      const cancelledOrder = {
        ...order,
        status: 'CANCELLED',
      };

      const {
        service,
        productModel,
        updateExec,
        abortTransaction,
        endSession,
      } = makeHarness({
        order,
        updatedOrder: cancelledOrder,
        updateModifiedCounts: [0],
      });

      await expect(
        service.cancelOrder(userId.toString(), orderId),
      ).rejects.toThrow(InternalServerErrorException);

      expect(productModel.updateOne).toHaveBeenCalledTimes(1);
      expect(updateExec).toHaveBeenCalledTimes(1);
      expect(abortTransaction).toHaveBeenCalledTimes(1);
      expect(endSession).toHaveBeenCalledTimes(1);
    });
  });
});
