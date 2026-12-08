import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

const PRODUCT_CATEGORIES = ['Agricultura de Precisão', 'Irrigação', 'Pecuária', 'Ferramentas', 'Insumos'] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

const PRODUCT_BRANDS = ['Biomatrix', 'AgroSense', 'MultiGrão', 'SafraMax'] as const;
export type ProductBrand = (typeof PRODUCT_BRANDS)[number];

@Schema()
export class Product {
    @Prop({ required: true, trim: true, unique: true, minlength: 3, maxlength: 100 })
    name: string;

    @Prop({ required: true, trim: true, minlength: 10, maxlength: 500 })
    description: string;

    @Prop({ required: true, trim: true, enum: PRODUCT_CATEGORIES })
    category: ProductCategory;

    @Prop({ required: true, trim: true, enum: PRODUCT_BRANDS })
    brand: ProductBrand;

    @Prop({ required: true, trim: true, default: true })
    active: boolean;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
