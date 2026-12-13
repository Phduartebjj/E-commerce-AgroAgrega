import { BadRequestException } from '@nestjs/common';
import { ShippingCalculatorService } from './shipping-calculator.service.js';

const service = new ShippingCalculatorService();

const product = {
  title: 'Sensor de Umidade do Solo',
  category: 'Agricultura de Precisão' as const,
  priceCents: 39990,
  originCep: '20211060',
};

const destination = {
  cep: '20000000',
  city: 'Rio de Janeiro',
  state: 'RJ',
};

describe('ShippingCalculatorService', () => {
  it('calcula o frete econômico em centavos inteiros', () => {
    const result = service.calculateEconomicShipping(
      product,
      1,
      destination,
    );

    expect(result).toBe(2187);
    expect(Number.isInteger(result)).toBe(true);
  });

  it('utiliza a tarifa local quando origem e destino são iguais', () => {
    const result = service.calculateEconomicShipping(
      product,
      1,
      { ...destination, cep: product.originCep },
    );

    expect(result).toBe(1887);
  });

  it('considera o CEP de origem específico de cada produto', () => {
    const localResult = service.calculateEconomicShipping(
      product,
      1,
      { ...destination, cep: product.originCep },
    );

    const otherProduct = {
      ...product,
      originCep: '01000000',
    };

    const regionalResult = service.calculateEconomicShipping(
      otherProduct,
      1,
      { ...destination, cep: product.originCep },
    );

    expect(localResult).not.toBe(regionalResult);
  });

  it('considera o peso declarado no título do produto', () => {
    const weightedProduct = {
      ...product,
      title: 'Sementes de milho híbrido 10 kg',
    };

    const weightedResult = service.calculateEconomicShipping(
      weightedProduct,
      2,
      destination,
    );

    const standardResult = service.calculateEconomicShipping(
      product,
      2,
      destination,
    );

    expect(weightedResult).toBeGreaterThan(standardResult);
  });

  it('aumenta o frete conforme a quantidade', () => {
    const oneUnit = service.calculateEconomicShipping(
      product,
      1,
      destination,
    );

    const twoUnits = service.calculateEconomicShipping(
      product,
      2,
      destination,
    );

    expect(twoUnits).toBeGreaterThan(oneUnit);
  });

  it('rejeita estado sem tarifa cadastrada', () => {
    expect(() =>
      service.calculateEconomicShipping(product, 1, {
        ...destination,
        state: 'XX',
      }),
    ).toThrow(BadRequestException);
  });
});
