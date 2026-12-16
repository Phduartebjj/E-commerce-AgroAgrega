import type { ProductApiRecord } from '@core/services/product/product.service';
import type { ProductModel } from '@models/product';

export function testProduct(overrides: Partial<ProductModel> = {}): ProductModel {
  return {
    id: 'sensor-test',
    title: 'Sensor de umidade',
    category: 'Agricultura de Precisão',
    description: 'Monitoramento de umidade na lavoura.',
    price: 250,
    images: ['sensor.webp', 'sensor-lateral.webp'],
    rating: 4.7,
    brand: 'AgroSense',
    weeklySales: 12,
    ...overrides,
  };
}

export function apiProduct(index: number): ProductApiRecord {
  return {
    id: index.toString(16).padStart(24, '0'),
    title: 'Sensor ' + index,
    category: 'Agricultura de Precisão',
    description: 'Monitoramento da lavoura.',
    images: ['sensor.webp'],
    brand: 'AgroSense',
    rating: 4.7,
    priceCents: 75000 + index,
    weeklySales: index,
    active: true,
    originCep: '20211060',
  };
}
