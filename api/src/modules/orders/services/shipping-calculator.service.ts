import { BadRequestException, Injectable } from '@nestjs/common';
import type { CepLocation } from '../../../common/services/cep-lookup.service.js';
import type { ProductCategory } from '../../products/schemas/product.schema.js';

export interface ShippingProduct {
  title: string;
  category: ProductCategory;
  priceCents: number;
  originCep: string;
}

const REGIONS = [
  { states: ['RJ'], base: 12.9, perKg: 1.4 },
  { states: ['ES', 'MG', 'SP'], base: 19.9, perKg: 1.8 },
  { states: ['PR', 'RS', 'SC'], base: 24.9, perKg: 2.2 },
  { states: ['DF', 'GO', 'MS', 'MT'], base: 29.9, perKg: 2.6 },
  {
    states: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'],
    base: 34.9,
    perKg: 3,
  },
  {
    states: ['AC', 'AM', 'AP', 'PA', 'RO', 'RR', 'TO'],
    base: 44.9,
    perKg: 3.8,
  },
];

const PACKAGES: Record<
  ProductCategory,
  { weight: number; width: number; height: number; length: number }
> = {
  'Agricultura de Precisão': {
    weight: 3,
    width: 35,
    height: 25,
    length: 40,
  },
  Irrigação: {
    weight: 2.5,
    width: 30,
    height: 20,
    length: 40,
  },
  Pecuária: {
    weight: 4,
    width: 30,
    height: 30,
    length: 40,
  },
  Insumos: {
    weight: 5.5,
    width: 25,
    height: 25,
    length: 30,
  },
  Ferramentas: {
    weight: 2,
    width: 20,
    height: 15,
    length: 40,
  },
};

@Injectable()
export class ShippingCalculatorService {
  calculateEconomicShipping(
    product: ShippingProduct,
    quantity: number,
    destination: CepLocation,
  ): number {
    const region = REGIONS.find((item) =>
      item.states.includes(destination.state.toUpperCase()),
    );

    if (!region) {
      throw new BadRequestException(
        'Não foi possível calcular o frete para este destino.',
      );
    }

    const pack = PACKAGES[product.category];

    const declaredWeight = product.title.match(/(\d+(?:[.,]\d+)?)\s*kg\b/i);

    const weight = declaredWeight
      ? Number(declaredWeight[1].replace(',', '.')) + 0.3
      : pack.weight;

    const volumetricWeight =
      (pack.width * pack.height * pack.length) / 6000;

    const billableWeight = Math.max(weight, volumetricWeight) * quantity;

    // Cada produto utiliza seu próprio CEP de origem.
    const samePostalCode = product.originCep === destination.cep;

    const baseCents = samePostalCode
      ? 990
      : Math.round(region.base * 100);

    // Equivalente à fórmula original, mantendo todos os valores em centavos.
    return Math.round(
      baseCents +
        billableWeight * region.perKg * 100 +
        product.priceCents * quantity * 0.002,
    );
  }
}
