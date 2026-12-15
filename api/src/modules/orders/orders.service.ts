import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  type ClientSession,
  type Connection,
  type Model,
  Types,
} from 'mongoose';
import { CepLookupService } from '../../common/services/cep-lookup.service.js';
import { User } from '../users/schemas/user.schema.js';
import { Product } from '../products/schemas/product.schema.js';
import { Coupon } from '../coupons/schemas/coupon.schema.js';
import { Order, type PaymentMethod, type Status } from './schemas/order.schema.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';
import type { ShippingQuoteDto } from './dto/shipping-quote.dto.js';
import type { ListAdminOrdersQueryDto } from './dto/list-admin-orders.dto.js';
import { ShippingCalculatorService } from './services/shipping-calculator.service.js';

function saoPauloDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const part = (type: string) =>
    parts.find((item) => item.type === type)!.value;

  return `${part('year')}${part('month')}${part('day')}`;
}

const STATUS_TRANSITIONS: Record<Status, readonly Status[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name)
    private readonly orderModel: Model<Order>,

    @InjectModel(Product.name)
    private readonly productModel: Model<Product>,

    @InjectModel(Coupon.name)
    private readonly couponModel: Model<Coupon>,

    @InjectModel(User.name)
    private readonly userModel: Model<User>,

    private readonly cepLookupService: CepLookupService,
    private readonly shippingCalculator: ShippingCalculatorService,

    @InjectConnection()
    private readonly connection: Connection,
  ) {}

  async quoteShipping(dto: ShippingQuoteDto) {
    const product = await this.productModel
      .findOne({
        _id: dto.productId,
        active: true,
      })
      .exec();

    if (!product) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Produto não encontrado ou indisponível.',
      });
    }

    const destination = await this.cepLookupService.findByCep(
      dto.destinationCep,
    );

    const options = this.shippingCalculator.calculateShippingOptions(
      {
        title: product.title,
        category: product.category,
        priceCents: product.priceCents,
        originCep: product.originCep,
      },
      dto.quantity,
      destination,
    );

    return {
      productId: product._id.toString(),
      quantity: dto.quantity,
      destinationPostalCode: destination.cep,
      destinationLabel: `${destination.city} – ${destination.state}`,
      originPostalCode: product.originCep,
      simulated: true as const,
      packageEstimated: true as const,
      options,
    };
  }

  async createOrder(userId: string, dto: CreateOrderDto) {
    // A consulta externa acontece antes de abrir a transação.
    const destination = await this.cepLookupService.findByCep(
      dto.shippingAddress.cep,
    );

    if (destination.state !== dto.shippingAddress.state) {
      throw new BadRequestException(
        'O estado informado não corresponde ao CEP de entrega.',
      );
    }

    const now = new Date();
    const session = await this.connection.startSession();

    try {
      const createdOrder = await session.withTransaction(
        async () => {
          // Todas as consultas e escritas abaixo participam da transação.
          const user = await this.userModel
            .findById(userId)
            .session(session)
            .exec();

          if (!user) {
            throw new NotFoundException('Usuário não encontrado.');
          }

          const productIds = dto.items.map((item) => item.productId);

          const products = await this.productModel
            .find({
              _id: { $in: productIds },
              active: true,
            })
            .session(session)
            .exec();

          const productsById = new Map(
            products.map((product) => [product._id.toString(), product]),
          );

          let couponDiscountPercent = 0;

          if (dto.couponCode) {
            const coupon = await this.findValidCoupon(
              dto.couponCode,
              user,
              now,
              session,
            );

            couponDiscountPercent = coupon.discountPercent;
          }

          let subtotalCents = 0;
          let shippingCents = 0;

          const orderItems: Array<{
            productId: Types.ObjectId;
            sellerId: Types.ObjectId;
            title: string;
            image: string;
            quantity: number;
            unitPriceCents: number;
            subtotalCents: number;
          }> = [];

          for (const item of dto.items) {
            const product = productsById.get(item.productId);

            if (!product) {
              throw new NotFoundException(
                `Produto ${item.productId} não encontrado ou indisponível.`,
              );
            }

            if (product.stock < item.quantity) {
              throw new ConflictException(
                `Estoque insuficiente para o produto "${product.title}".`,
              );
            }

            const image = product.images[0];

            if (!image) {
              throw new ConflictException(
                `O produto "${product.title}" não possui imagem cadastrada.`,
              );
            }

            // O preço é sempre obtido do MongoDB.
            const unitPriceCents = product.priceCents;
            const itemSubtotalCents = unitPriceCents * item.quantity;

            subtotalCents += itemSubtotalCents;

            const shippingOptions =
              this.shippingCalculator.calculateShippingOptions(
                {
                  title: product.title,
                  category: product.category,
                  priceCents: unitPriceCents,
                  originCep: product.originCep,
                },
                item.quantity,
                destination,
              );

            const selectedShippingOption = shippingOptions.find(
              (option) => option.id === (dto.shippingOption ?? 'economic'),
            );

            if (!selectedShippingOption) {
              throw new BadRequestException(
                'A opção de entrega selecionada não está disponível.',
              );
            }

            shippingCents += selectedShippingOption.priceCents;

            orderItems.push({
              productId: product._id,
              sellerId: product.sellerId,
              title: product.title,
              image,
              quantity: item.quantity,
              unitPriceCents,
              subtotalCents: itemSubtotalCents,
            });
          }

          const couponDiscountCents = Math.round(
            (subtotalCents * couponDiscountPercent) / 100,
          );

          const subtotalAfterCoupon = subtotalCents - couponDiscountCents;

          // Desconto de 10% para Pix, aplicado depois do cupom.
          const pixDiscountCents =
            dto.paymentMethod === 'PIX'
              ? Math.round(subtotalAfterCoupon * 0.1)
              : 0;

          const discountCents = couponDiscountCents + pixDiscountCents;

          const totalCents = subtotalCents - discountCents + shippingCents;

          // Reserva atômica do estoque dentro da transação.
          for (const item of orderItems) {
            const result = await this.productModel
              .updateOne(
                {
                  _id: item.productId,
                  active: true,
                  stock: { $gte: item.quantity },
                },
                { $inc: { stock: -item.quantity } },
              )
              .session(session)
              .exec();

            if (result.modifiedCount !== 1) {
              throw new ConflictException(
                `Estoque insuficiente para o produto "${item.title}". Atualize o carrinho.`,
              );
            }
          }

          // O pedido é criado na mesma transação das reservas de estoque.
          const [order] = await this.orderModel.create(
            [
              {
                userId: user._id,
                paymentMethod: dto.paymentMethod as PaymentMethod,
                shippingOption: dto.shippingOption ?? 'economic',
                items: orderItems,
                subtotalCents,
                discountCents,
                shippingCents,
                totalCents,
                ...(dto.couponCode ? { couponCode: dto.couponCode } : {}),
                shippingAddress: {
                  ...dto.shippingAddress,
                  cep: destination.cep,
                  state: destination.state,
                },
              },
            ],
            { session },
          );

          return order;
        },
        {
          readPreference: 'primary',
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        },
      );

      if (!createdOrder) {
        throw new InternalServerErrorException(
          'Não foi possível confirmar a criação do pedido.',
        );
      }

      return createdOrder;
    } finally {
      await session.endSession();
    }
  }

  async findMyOrders(userId: string) {
    return this.orderModel.find({ userId }).sort({ createdAt: -1 }).exec();
  }

  async findAllAdminOrders(query: ListAdminOrdersQueryDto) {
    const filter = query.status ? { status: query.status } : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.orderModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .exec(),
      this.orderModel.countDocuments(filter).exec(),
    ]);

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async findMyOrderById(userId: string, orderId: string) {
    const order = await this.orderModel
      .findOne({
        _id: orderId,
        userId,
      })
      .exec();

    if (!order) {
      throw new NotFoundException('Pedido não encontrado.');
    }

    return order;
  }

  async cancelOrder(userId: string, orderId: string) {
    return this.transitionOrderStatus(orderId, 'CANCELLED', {
      userId,
      allowedCurrentStatuses: ['PENDING'],
    });
  }

  /**
   * Atualiza o status de um pedido respeitando a máquina de estados.
   * Repetições do mesmo status são idempotentes.
   */
  async updateStatus(orderId: string, nextStatus: Status) {
    return this.transitionOrderStatus(orderId, nextStatus);
  }

  private async transitionOrderStatus(
    orderId: string,
    nextStatus: Status,
    options: {
      userId?: string;
      allowedCurrentStatuses?: readonly Status[];
    } = {},
  ) {
    const session = await this.connection.startSession();

    try {
      const updatedOrder = await session.withTransaction(
        async () => {
          const orderFilter = {
            _id: orderId,
            ...(options.userId ? { userId: options.userId } : {}),
          };

          const order = await this.orderModel
            .findOne(orderFilter)
            .session(session)
            .exec();

          if (!order) {
            throw new NotFoundException('Pedido não encontrado.');
          }

          if (
            options.allowedCurrentStatuses &&
            !options.allowedCurrentStatuses.includes(order.status)
          ) {
            throw new ConflictException(
              'Somente pedidos pendentes podem ser cancelados pelo cliente.',
            );
          }

          // Repetições de eventos externos não atualizam nem repõem estoque.
          if (order.status === nextStatus) {
            return order;
          }

          if (!STATUS_TRANSITIONS[order.status].includes(nextStatus)) {
            throw new ConflictException(
              `Não é permitido alterar o status de ${order.status} para ${nextStatus}.`,
            );
          }

          // A condição de status atual impede atualizações concorrentes
          // de sobrescreverem uma transição já realizada.
          const updated = await this.orderModel
            .findOneAndUpdate(
              {
                ...orderFilter,
                status: order.status,
              },
              {
                $set: { status: nextStatus },
              },
              { new: true },
            )
            .session(session)
            .exec();

          if (!updated) {
            throw new ConflictException(
              'O status do pedido foi alterado por outra operação. Atualize e tente novamente.',
            );
          }

          if (nextStatus === 'CANCELLED') {
            // A restauração participa da mesma transação da mudança de status.
            for (const item of order.items) {
              const result = await this.productModel
                .updateOne(
                  { _id: item.productId },
                  { $inc: { stock: item.quantity } },
                )
                .session(session)
                .exec();

              if (result.modifiedCount !== 1) {
                throw new InternalServerErrorException(
                  `Não foi possível restaurar o estoque do produto "${item.title}".`,
                );
              }
            }
          }

          return updated;
        },
        {
          readPreference: 'primary',
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        },
      );

      if (!updatedOrder) {
        throw new InternalServerErrorException(
          'Não foi possível confirmar a atualização do pedido.',
        );
      }

      return updatedOrder;
    } finally {
      await session.endSession();
    }
  }

  private async findValidCoupon(
    input: string,
    user: User,
    now: Date,
    session: ClientSession,
  ): Promise<Coupon> {
    const match = input.match(/^([A-Z0-9]{1,30})(?:-(\d{8}))?$/);

    if (!match) {
      throw new BadRequestException('Código de cupom inválido.');
    }

    const [, baseCode, dateSuffix] = match;

    if (dateSuffix && dateSuffix !== saoPauloDateKey(now)) {
      throw new BadRequestException('Este cupom diário expirou.');
    }

    const coupon = await this.couponModel
      .findOne({ code: baseCode, active: true })
      .session(session)
      .exec();

    if (!coupon) {
      throw new BadRequestException('Cupom inválido ou inativo.');
    }

    if (coupon.validFrom && now < coupon.validFrom) {
      throw new BadRequestException('Este cupom ainda não está válido.');
    }

    if (coupon.validUntil && now > coupon.validUntil) {
      throw new BadRequestException('Este cupom expirou.');
    }

    if (coupon.membersOnly && !user.agroPlus?.active) {
      throw new ForbiddenException(
        'Este cupom é exclusivo para membros Agro Plus.',
      );
    }

    return coupon;
  }
}
