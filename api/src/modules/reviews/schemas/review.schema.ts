import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Review {
  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'Product' })
  productId: Types.ObjectId;

  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true, type: String, trim: true })
  authorName: string;

  @Prop({
    required: true,
    type: Number,
    min: 1,
    max: 5,
    validate: {
      validator: (v: number) => Number.isInteger(v),
      message: 'A avaliação deve ser um número inteiro entre 1 e 5',
    },
  })
  stars: number;

  @Prop({
    required: true,
    type: String,
    trim: true,
    minlength: 10,
    maxlength: 1000,
  })
  text: string;

  createdAt: Date;
  updatedAt: Date;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index({ productId: 1, createdAt: -1 });
ReviewSchema.index({ productId: 1, userId: 1 }, { unique: true });
