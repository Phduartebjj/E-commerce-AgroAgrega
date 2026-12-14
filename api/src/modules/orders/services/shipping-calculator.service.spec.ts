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
    const result = service.calculateEconomicShipping(product, 1, destination);

    expect(result).toBe(2187);
    expect(Number.isInteger(result)).toBe(true);
  });

  it('retorna as modalidades econômica e expressa com seus prazos', () => {
    const options = service.calculateShippingOptions(product, 1, destination);

    expect(options).toHaveLength(2);

    expect(options[0]).toEqual({
      id: 'economic',
      carrier: 'AgroAgrega',
      service: 'Entrega econômica',
      priceCents: 2187,
      deliveryDays: {
        min: 2,
        max: 4,
      },
    });

    expect(options[1]).toEqual({
      id: 'express',
      carrier: 'AgroAgrega',
      service: 'Entrega expressa',
      priceCents: 4190,
      deliveryDays: {
        min: 1,
        max: 2,
      },
    });
  });

  it('utiliza a tarifa local quando origem e destino são iguais', () => {
    const result = service.calculateEconomicShipping(product, 1, {
      ...destination,
      cep: product.originCep,
    });

    expect(result).toBe(1887);
  });

  it('aplica prazo e tarifa local nas duas modalidades', () => {
    const options = service.calculateShippingOptions(product, 1, {
      ...destination,
      cep: product.originCep,
    });

    expect(options[0].priceCents).toBe(1887);
    expect(options[0].deliveryDays).toEqual({
      min: 1,
      max: 2,
    });

    expect(options[1].priceCents).toBe(3725);
    expect(options[1].deliveryDays).toEqual({
      min: 1,
      max: 1,
    });
  });

  it('considera o CEP de origem específico de cada produto', () => {
    const localResult = service.calculateEconomicShipping(product, 1, {
      ...destination,
      cep: product.originCep,
    });

    const otherProduct = {
      ...product,
      originCep: '01000000',
    };

    const regionalResult = service.calculateEconomicShipping(otherProduct, 1, {
      ...destination,
      cep: product.originCep,
    });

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
    const oneUnit = service.calculateEconomicShipping(product, 1, destination);

    const twoUnits = service.calculateEconomicShipping(product, 2, destination);

    expect(twoUnits).toBeGreaterThan(oneUnit);
  });

  it('mantém o frete expresso mais caro e com prazo menor', () => {
    const [economic, express] = service.calculateShippingOptions(
      product,
      2,
      destination,
    );

    expect(express.priceCents).toBeGreaterThan(economic.priceCents);
    expect(express.deliveryDays.max).toBeLessThan(economic.deliveryDays.max);
  });

  it('rejeita estado sem tarifa cadastrada', () => {
    expect(() =>
      service.calculateShippingOptions(product, 1, {
        ...destination,
        state: 'XX',
      }),
    ).toThrow(BadRequestException);
  });
});

describe('Cobertura de estados e categorias', () => {
  it('calcula opções válidas para todas as 27 UFs brasileiras', () => {
    const states = [
      'AC',
      'AL',
      'AP',
      'AM',
      'BA',
      'CE',
      'DF',
      'ES',
      'GO',
      'MA',
      'MT',
      'MS',
      'MG',
      'PA',
      'PB',
      'PR',
      'PE',
      'PI',
      'RJ',
      'RN',
      'RS',
      'RO',
      'RR',
      'SC',
      'SP',
      'SE',
      'TO',
    ];

    for (const state of states) {
      const options = service.calculateShippingOptions(product, 1, {
        ...destination,
        state,
      });

      expect(options).toHaveLength(2);

      for (const option of options) {
        expect(Number.isInteger(option.priceCents)).toBe(true);
        expect(option.priceCents).toBeGreaterThan(0);
        expect(option.deliveryDays.min).toBeGreaterThan(0);
        expect(option.deliveryDays.max).toBeGreaterThanOrEqual(
          option.deliveryDays.min,
        );
      }
    }
  });

  it.each([
    ['Agricultura de Precisão', 2187],
    ['Irrigação', 1930],
    ['Pecuária', 2210],
    ['Insumos', 2140],
    ['Ferramentas', 1650],
  ] as const)(
    'calcula corretamente a embalagem da categoria %s',
    (category, expectedPriceCents) => {
      const [economic] = service.calculateShippingOptions(
        { ...product, category },
        1,
        destination,
      );

      expect(economic.priceCents).toBe(expectedPriceCents);
    },
  );
});
