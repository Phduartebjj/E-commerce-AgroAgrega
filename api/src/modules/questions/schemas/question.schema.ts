import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ _id: false })
export class Answer {
  @Prop({ required: true, type: String, trim: true, maxlength: 500 })
  text: string;
  @Prop({ required: true, type: Date, default: () => new Date() })
  answeredAt: Date;
}
export const AnswerSchema = SchemaFactory.createForClass(Answer);

@Schema({ timestamps: true })
export class Question {
  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'Product' })
  productId: Types.ObjectId;

  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true, type: String, trim: true })
  authorName: string;

  @Prop({ required: true, type: String, trim: true, maxlength: 500 })
  text: string;

  @Prop({ type: AnswerSchema })
  answer?: Answer;

  createdAt: Date;
  updatedAt: Date;
}

export const QuestionSchema = SchemaFactory.createForClass(Question);
QuestionSchema.index({ productId: 1, createdAt: -1 });
