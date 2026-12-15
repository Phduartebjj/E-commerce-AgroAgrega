import { AddressModel } from './address.model';
import type { ShippingOptionId } from './shipping';

export interface OrderModel {
  shippingOption?: ShippingOptionId;
  id: string;
  mercadoPagoPreferenceId?: string;
  userId: string;
  customerName: string;
  items: OrderItemModel[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  paymentMethod: OrderPaymentMethod;
  address: Omit<AddressModel, 'id'>;
}

export enum OrderStatus {
  Pending = 'Pendente',
  Confirmed = 'Confirmado',
  Shipped = 'À caminho',
  Delivered = 'Entregue',
  Cancelled = 'Cancelado',
}

export enum OrderPaymentMethod {
  CreditCard = 'Cartão de Crédito',
  DebitCard = 'Cartão de Débito',
  Pix = 'Pix',
  Boleto = 'Boleto',
  MercadoPago = 'Mercado Pago Checkout Pro',
}

export interface OrderItemModel {
  imgSrc: string;
  productId: string;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}
