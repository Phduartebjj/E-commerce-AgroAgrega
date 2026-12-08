import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class Coupon {
  @Prop({
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    match: [/^[A-Z0-9]+$/, 'O código deve ter só letras e números'],
    maxlength: 30,
  })
  code: string;
  @Prop({
    min: 1,
    max: 99,
    required: true,
    validate: {
      validator: (v: number) => Number.isInteger(v),
      message: 'O desconto deve ser um número inteiro',
    },
    type: Number,
  })
  discountPercent: number;
  @Prop({ type: Date, required: false })
  validFrom?: Date;
  @Prop({ type: Date, required: false })
  validUntil?: Date;
  @Prop({ type: Boolean, default: false })
  membersOnly: boolean;

  @Prop({ default: true, type: Boolean })
  active: boolean;
}
export const CouponSchema = SchemaFactory.createForClass(Coupon);
