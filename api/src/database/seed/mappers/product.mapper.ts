import { Types } from 'mongoose';
import { STORAGE_ORIGIN_CEP } from '../../../modules/products/constants.js';
import { FrontProduct } from '../data/products.data.js';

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
