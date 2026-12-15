import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, type Types } from 'mongoose';

@Schema({ _id: false })
export class CartItem {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;
  @Prop({
    type: Number,
    required: true,
    min: [1, 'A quantidade mínima é 1'],
    max: [99, 'A quantidade máxima é 99'],
    validate: {
      validator: (v: number) => Number.isInteger(v),
      message: 'A quantidade deve ser um número inteiro',
    },
  })
  quantity: number;
}

export const CartItemSchema = SchemaFactory.createForClass(CartItem);
@Schema({ timestamps: true, optimisticConcurrency: true })
export class Cart {
  @Prop({
    type: SchemaTypes.ObjectId,
    ref: 'User',
    unique: true,
    required: true,
  })
  userId: Types.ObjectId;
  @Prop({ type: [CartItemSchema], default: [] })
  items: CartItem[];
}
export const CartSchema = SchemaFactory.createForClass(Cart);
