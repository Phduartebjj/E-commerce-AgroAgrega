import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export const PRODUCT_CATEGORIES = [
  'Agricultura de Precisão',
  'Irrigação',
  'Pecuária',
  'Ferramentas',
  'Insumos',
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PRODUCT_BRANDS = [
  'Biomatrix',
  'AgroSense',
  'MultiGrão',
  'SafraMax',
] as const;
export type ProductBrand = (typeof PRODUCT_BRANDS)[number];

@Schema({ _id: false })
export class FlashOffer {
  @Prop({
    required: true,
    min: [1, 'O desconto deve estar entre 1 e 99'],
    max: [99, 'O desconto deve estar entre 1 e 99'],
    type: Number,
  })
  discountPercent: number;

  @Prop({ type: Date, required: true })
  endsAt: Date;
}

export const FlashOfferSchema = SchemaFactory.createForClass(FlashOffer);

@Schema({ timestamps: true })
export class Product {
  @Prop({
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 100,
    type: String,
  })
  title: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 80,
    match: [/^[a-zA-Z0-9-]+$/, 'Identificador do catálogo inválido'],
  })
  catalogId: string;

  @Prop({
    required: true,
    trim: true,
    minlength: 10,
    maxlength: 500,
    type: String,
  })
  description: string;

  @Prop({
    required: true,
    type: Number,
    validate: {
      validator: (priceCents: number) => Number.isInteger(priceCents),
      message:
        'O preço deve estar em centavos inteiros (ex.: 4990 para R$ 49,90)',
    },
    min: 0,
  })
  priceCents: number;

  @Prop({
    required: false,
    type: Number,
    validate: {
      validator: (originalPriceCents: number) =>
        Number.isInteger(originalPriceCents),
      message:
        'O preço original deve estar em centavos inteiros (ex.: 5990 para R$ 59,90)',
    },
    min: 0,
  })
  originalPriceCents?: number;

  @Prop({
    required: true,
    trim: true,
    enum: { values: PRODUCT_CATEGORIES, message: 'Categoria inválida' },
    type: String,
  })
  category: ProductCategory;

  @Prop({
    required: false,
    trim: true,
    enum: { values: PRODUCT_BRANDS, message: 'Marca inválida' },
    type: String,
  })
  brand?: ProductBrand;

  @Prop({ type: [String], default: () => [] })
  images: string[];

  @Prop({
    required: true,
    min: 0,
    type: Number,
    validate: {
      validator: (stock: number) => Number.isInteger(stock),
      message:
        'O estoque deve estar em unidades inteiras (ex.: 10 para 10 unidades)',
    },
  })
  stock: number;

  @Prop({ type: Number, min: 0, max: 5, default: 0 })
  rating: number;

  @Prop({
    type: Number,
    default: 0,
    min: 0,
    validate: {
      validator: (reviewCount: number) => Number.isInteger(reviewCount),
      message:
        'A quantidade de avaliações deve estar em unidades inteiras (ex.: 10 para 10 avaliações)',
    },
  })
  reviewCount: number;

  @Prop({
    type: Number,
    default: 0,
    min: 0,
    validate: {
      validator: (weeklySales: number) => Number.isInteger(weeklySales),
      message:
        'A quantidade de vendas semanais deve estar em unidades inteiras (ex.: 10 para 10 vendas)',
    },
  })
  weeklySales: number;

  @Prop({ type: FlashOfferSchema, required: false })
  flashOffer?: FlashOffer;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  sellerId: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    trim: true,
    match: [/^\d{8}$/, 'O CEP de origem deve ter 8 dígitos'],
  })
  originCep: string;

  @Prop({ default: true, type: Boolean })
  active: boolean;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

ProductSchema.index(
  { title: 'text', description: 'text' },
  { default_language: 'portuguese', weights: { title: 3, description: 1 } },
);
ProductSchema.index({ catalogId: 1 }, { unique: true, sparse: true });
