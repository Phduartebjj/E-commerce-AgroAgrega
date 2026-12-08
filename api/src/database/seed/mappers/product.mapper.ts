import { Types } from 'mongoose';
import { FrontProduct } from '../data/products.data.js';

export const STORAGE_ORIGIN_CEP = '20211060';

export function toProductDocument(
  product: FrontProduct,
  sellerId: Types.ObjectId,
) {
  const { price, originalPrice, ...rest } = product;

  return {
    ...rest,
    priceCents: Math.round(price * 100),
    ...(originalPrice !== undefined
      ? { originalPriceCents: Math.round(originalPrice * 100) }
      : {}),
    sellerId,
    originCep: STORAGE_ORIGIN_CEP,
  };
}
