import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

export const PAYMENT_METHODS = [
  'PIX',
  'CREDIT_CARD',
  'DEBIT_CARD',
  'BOLETO',
  'MERCADO_PAGO',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const SHIPPING_OPTIONS = ['economic', 'express'] as const;
export type ShippingOption = (typeof SHIPPING_OPTIONS)[number];

export const STATUS = [
  'PENDING',
  'CONFIRMED',
  'CANCELLED',
  'SHIPPED',
  'DELIVERED',
] as const;
export type Status = (typeof STATUS)[number];

const centsProp = {
  type: Number,
  min: 0,
  validate: {
    validator: Number.isInteger,
    message: 'Valor deve ser inteiro (centavos)',
  },
};

@Schema({ _id: false })
export class OrderItem {
  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'Product' })
  productId: Types.ObjectId;

  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'User' })
  sellerId: Types.ObjectId;
  @Prop({ required: true, type: String, trim: true })
  title: string;
  @Prop({ type: String, required: true })
  image: string;
  @Prop({
    required: true,
    type: Number,
    min: 1,
    max: 99,
    validate: {
      validator: (v: number) => Number.isInteger(v),
      message: 'A quantidade deve ser um número inteiro',
    },
  })
  quantity: number;

  @Prop({ required: true, ...centsProp })
  unitPriceCents: number;

  @Prop({ required: true, ...centsProp })
  subtotalCents: number;
}
export const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

@Schema({ _id: false })
export class ShippingAddress {
  @Prop({ type: String, required: true, trim: true })
  fullName: string;
  @Prop({ type: String, required: true, trim: true, match: /^\d{8}$/ })
  cep: string;
  @Prop({ type: String, required: true, trim: true })
  address: string;
  @Prop({ type: String, required: true, trim: true })
  number: string;
  @Prop({ type: String, required: true, trim: true })
  neighborhood: string;
  @Prop({ type: String, required: true, trim: true })
  city: string;
  @Prop({
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    match: /^[A-Z]{2}$/,
  })
  state: string;
  @Prop({ type: String, required: false, trim: true })
  complement?: string;
  @Prop({ type: String, required: false, trim: true })
  referencePoint?: string;
}
export const ShippingAddressSchema =
  SchemaFactory.createForClass(ShippingAddress);

@Schema({ timestamps: true })
export class Order {
  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true, enum: SHIPPING_OPTIONS, type: String, default: 'economic' })
  shippingOption: ShippingOption;

  @Prop({ required: true, enum: PAYMENT_METHODS, type: String })
  paymentMethod: PaymentMethod;

  @Prop({ enum: STATUS, default: 'PENDING', type: String })
  status: Status;

  @Prop({
    type: [OrderItemSchema],
    validate: {
      validator: (v: OrderItem[]) => v.length > 0,
      message: 'O pedido deve conter pelo menos um item',
    },
  })
  items: OrderItem[];

  @Prop({ required: true, ...centsProp })
  subtotalCents: number;
  @Prop({ default: 0, ...centsProp })
  discountCents: number;
  @Prop({ required: true, ...centsProp })
  shippingCents: number;
  @Prop({ required: true, ...centsProp })
  totalCents: number;
  @Prop({ type: String, trim: true, uppercase: true })
  couponCode?: string;

  @Prop({ type: String, trim: true })
  mercadoPagoPreferenceId?: string;

  @Prop({ type: String, select: false })
  mercadoPagoPreferenceRequestId?: string;

  @Prop({ required: true, type: ShippingAddressSchema })
  shippingAddress: ShippingAddress;
}

export const OrderSchema = SchemaFactory.createForClass(Order);
OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ createdAt: -1 });
