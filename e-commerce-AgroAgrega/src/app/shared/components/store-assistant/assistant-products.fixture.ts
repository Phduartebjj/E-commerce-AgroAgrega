import { testProduct } from '@mocks/product-fixtures';
import type { ProductCategory } from '@models/product';

function sample(id: string, category: ProductCategory, title: string, price: number, brand = 'AgroSense') {
  return testProduct({ id, category, title, price, brand, description: `Teste de ${category}.` });
}

export const assistantProducts = [
  sample('station', 'Agricultura de Precisão', 'Estação Meteorológica', 1250),
  testProduct(),
  sample('mower', 'Ferramentas', 'Roçadeira para jardim', 425, 'SafraMax'),
  sample('drill', 'Ferramentas', 'Furadeira', 210),
  sample('sprayer', 'Ferramentas', 'Pulverizador Costal a Bateria 20 L', 385),
  sample('saw', 'Ferramentas', 'Serra circular', 720),
  sample('maize', 'Insumos', 'Sementes de milho 5 kg', 149, 'Biomatrix'),
  sample('soy', 'Insumos', 'Sementes de soja 5 kg', 189, 'Biomatrix'),
  sample('fertilizer', 'Insumos', 'Fertilizante foliar', 96, 'MultiGrão'),
  sample('feed', 'Pecuária', 'Bebedouro 120 L', 300),
  sample('controller', 'Irrigação', 'Controlador de irrigação', 370),
  sample('pump', 'Irrigação', 'Bomba Submersa Solar 750 W', 790),
  sample('valve', 'Irrigação', 'Válvula de irrigação 24 V', 240),
  sample('sprinkler', 'Irrigação', 'Aspersor para horta', 82),
  { ...sample('drip', 'Irrigação', 'Kit de gotejamento', 200), flashOffer: true, flashOfferDiscount: 20 },
];
