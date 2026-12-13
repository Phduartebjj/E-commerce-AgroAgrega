export interface FrontProduct {
  catalogId: string;
  title: string;
  description: string;
  category: string;
  brand?: string;
  price: number;
  originalPrice?: number;
  images: string[];
  rating: number;
  reviewCount: number;
  weeklySales?: number;
}

export const SEED_PRODUCTS: FrontProduct[] = [
  {
    catalogId: '1dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Kit Estação Meteorológica Inteligente AgroSense Pro',
    description:
      'Sistema completo com sensores de vento, chuva e umidade para monitoramento em campo.',
    category: 'Agricultura de Precisão',
    brand: 'AgroSense',
    price: 2899.9,
    images: [
      'assets/images/generated-products/product-001.webp',
      'assets/images/generated-product-views/product-001-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 38,
    reviewCount: 2,
  },
  {
    catalogId: '2dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Sementes de milho híbrido SafraMax 5 kg',
    description:
      'Semente de alta produtividade com vigor e uniformidade no plantio.',
    category: 'Insumos',
    brand: 'Biomatrix',
    price: 189.9,
    originalPrice: 229.9,
    images: [
      'assets/images/generated-products/product-002.webp',
      'assets/images/generated-product-views/product-002-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 97,
    reviewCount: 2,
  },
  {
    catalogId: '3dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Sementes de capim braquiária Elite 10 kg',
    description:
      'Forragem de qualidade para pastejo contínuo e melhoramento do rebanho.',
    category: 'Insumos',
    brand: 'MultiGrão',
    price: 269.9,
    images: [
      'assets/images/generated-products/product-003.webp',
      'assets/images/generated-product-views/product-003-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 84,
    reviewCount: 2,
  },
  {
    catalogId: '4dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Kit Irrigação por Gotejamento 500 m²',
    description:
      'Sistema eficiente para irrigação localizada, economizando água e energia.',
    category: 'Irrigação',
    brand: 'AgroSense',
    price: 749.9,
    originalPrice: 899.9,
    images: [
      'assets/images/generated-products/product-004.webp',
      'assets/images/generated-product-views/product-004-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 73,
    reviewCount: 2,
  },
  {
    catalogId: '5dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Roçadeira Profissional AgroForce 43 cc',
    description:
      'Potência para limpeza e manutenção em áreas agrícolas e rurais.',
    category: 'Ferramentas',
    brand: 'AgroSense',
    price: 1199.9,
    originalPrice: 1399.9,
    images: [
      'assets/images/generated-products/product-005.webp',
      'assets/images/generated-product-views/product-005-angle.jpg',
    ],
    rating: 4.5,
    weeklySales: 56,
    reviewCount: 2,
  },
  {
    catalogId: '6dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Bebedouro Automático para Bovinos 70 L',
    description:
      'Estrutura resistente com capacidade para manter água limpa e estável.',
    category: 'Pecuária',
    brand: 'AgroSense',
    price: 489.9,
    images: [
      'assets/images/generated-products/product-006.webp',
      'assets/images/generated-product-views/product-006-angle.jpg',
    ],
    rating: 4.4,
    weeklySales: 41,
    reviewCount: 2,
  },
  {
    catalogId: '7dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Sensor de Umidade do Solo AgroSense',
    description:
      'Monitora a umidade do solo em tempo real para irrigação inteligente.',
    category: 'Agricultura de Precisão',
    brand: 'SafraMax',
    price: 399.9,
    images: [
      'assets/images/generated-products/product-007.webp',
      'assets/images/generated-product-views/product-007-angle.jpg',
    ],
    rating: 5,
    weeklySales: 52,
    reviewCount: 1,
  },
  {
    catalogId: '8dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Bomba d’Água Solar 1,5 CV para Irrigação',
    description:
      'Solução sustentável para irrigação com autonomia energética solar.',
    category: 'Irrigação',
    brand: 'AgroSense',
    price: 1699.9,
    originalPrice: 1999.9,
    images: [
      'assets/images/generated-products/product-008.webp',
      'assets/images/generated-product-views/product-008-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 35,
    reviewCount: 2,
  },
  {
    catalogId: '9dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Sal Mineral Proteinado Premium 25 kg',
    description:
      'Complemento nutricional para otimizar o desempenho e saúde do rebanho.',
    category: 'Pecuária',
    brand: 'MultiGrão',
    price: 139.9,
    originalPrice: 169.9,
    images: [
      'assets/images/generated-products/product-009.webp',
      'assets/images/generated-product-views/product-009-angle.jpg',
    ],
    rating: 4.3,
    weeklySales: 89,
    reviewCount: 2,
  },
  {
    catalogId: '10dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Tesoura de Poda Profissional Inox',
    description:
      'Corte preciso e durabilidade para podas de plantas e árvores.',
    category: 'Ferramentas',
    brand: 'AgroSense',
    price: 89.9,
    originalPrice: 109.9,
    images: [
      'assets/images/generated-products/product-010.webp',
      'assets/images/generated-product-views/product-010-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 112,
    reviewCount: 2,
  },
  {
    catalogId: '11dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'Fertilizante Granulado NPK 20-05-20 25 kg',
    description:
      'Fertilizante equilibrado para alta produtividade em diversas culturas.',
    category: 'Insumos',
    brand: 'MultiGrão',
    price: 219.9,
    images: [
      'assets/images/generated-products/product-011.webp',
      'assets/images/generated-product-views/product-011-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 102,
    reviewCount: 2,
  },
  {
    catalogId: '12dsoifjasdf-1234-5678-90ab-cdefghijklmn',
    title: 'GPS Agrícola de Alta Precisão AgroNav',
    description:
      'Georreferenciamento e navegação para operação agrícola com precisão.',
    category: 'Agricultura de Precisão',
    brand: 'AgroSense',
    price: 3490,
    images: [
      'assets/images/generated-products/product-012.webp',
      'assets/images/generated-product-views/product-012-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 26,
    reviewCount: 2,
  },
  {
    catalogId: 'agro-013',
    title: 'Drone Agrícola para Mapeamento Aéreo X8',
    description:
      'Mapeamento rápido de lavouras com câmera multiespectral e planejamento automático de voo.',
    category: 'Agricultura de Precisão',
    brand: 'AgroSense',
    price: 4899.9,
    images: [
      'assets/images/generated-products/product-013.webp',
      'assets/images/generated-product-views/product-013-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 31,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-014',
    title: 'Monitor de Plantio SafraView 7 polegadas',
    description:
      'Acompanha linha a linha a distribuição de sementes e alerta falhas durante o plantio.',
    category: 'Agricultura de Precisão',
    brand: 'SafraMax',
    price: 2399.9,
    images: [
      'assets/images/generated-products/product-014.webp',
      'assets/images/generated-product-views/product-014-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 42,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-015',
    title: 'Leitor Portátil de Índice Vegetativo NDVI',
    description:
      'Identifica variações no vigor das plantas para orientar inspeções e correções localizadas.',
    category: 'Agricultura de Precisão',
    brand: 'AgroSense',
    price: 1799.9,
    images: [
      'assets/images/generated-products/product-015.webp',
      'assets/images/generated-product-views/product-015-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 24,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-016',
    title: 'Kit Telemetria para Tanques e Reservatórios',
    description:
      'Monitora nível, consumo e alertas de reservatórios pelo celular, mesmo em áreas remotas.',
    category: 'Agricultura de Precisão',
    brand: 'MultiGrão',
    price: 1299.9,
    images: [
      'assets/images/generated-products/product-016.webp',
      'assets/images/generated-product-views/product-016-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 36,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-017',
    title: 'Piloto Automático Agrícola AgroPilot Lite',
    description:
      'Auxilia a condução em linhas paralelas e reduz sobreposição em operações de campo.',
    category: 'Agricultura de Precisão',
    brand: 'AgroSense',
    price: 4490,
    images: [
      'assets/images/generated-products/product-017.webp',
      'assets/images/generated-product-views/product-017-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 19,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-018',
    title: 'Medidor Digital de Compactação do Solo',
    description:
      'Mede a resistência do solo em diferentes profundidades para apoiar o manejo correto.',
    category: 'Agricultura de Precisão',
    brand: 'SafraMax',
    price: 899.9,
    images: [
      'assets/images/generated-products/product-018.webp',
      'assets/images/generated-product-views/product-018-angle.jpg',
    ],
    rating: 4.5,
    weeklySales: 27,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-019',
    title: 'Antena GNSS de Precisão Centimétrica',
    description:
      'Receptor robusto para levantamentos, orientação de máquinas e demarcação de áreas.',
    category: 'Agricultura de Precisão',
    brand: 'AgroSense',
    price: 3299.9,
    images: [
      'assets/images/generated-products/product-019.webp',
      'assets/images/generated-product-views/product-019-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 22,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-020',
    title: 'Kit de Câmeras para Monitoramento de Máquinas',
    description:
      'Conjunto com câmera traseira e tela para ampliar a segurança na operação agrícola.',
    category: 'Agricultura de Precisão',
    brand: 'MultiGrão',
    price: 749.9,
    images: [
      'assets/images/generated-products/product-020.webp',
      'assets/images/generated-product-views/product-020-angle.jpg',
    ],
    rating: 4.4,
    weeklySales: 34,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-021',
    title: 'Aspersor de Impacto Metálico 1 polegada',
    description:
      'Aspersor regulável de alta resistência para pastagens, hortas e cultivos extensivos.',
    category: 'Irrigação',
    brand: 'AgroSense',
    price: 189.9,
    images: [
      'assets/images/generated-products/product-021.webp',
      'assets/images/generated-product-views/product-021-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 68,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-022',
    title: 'Filtro de Discos para Irrigação 2 polegadas',
    description:
      'Retém partículas e protege emissores, prolongando a vida útil do sistema de irrigação.',
    category: 'Irrigação',
    brand: 'SafraMax',
    price: 329.9,
    images: [
      'assets/images/generated-products/product-022.webp',
      'assets/images/generated-product-views/product-022-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 54,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-023',
    title: 'Mangueira Gotejadora Reforçada 1.000 m',
    description:
      'Distribuição uniforme de água com emissores integrados para linhas de cultivo extensas.',
    category: 'Irrigação',
    brand: 'AgroSense',
    price: 999.9,
    images: [
      'assets/images/generated-products/product-023.webp',
      'assets/images/generated-product-views/product-023-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 39,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-024',
    title: 'Controlador de Irrigação Wi-Fi 8 Setores',
    description:
      'Programa ciclos e setores pelo aplicativo para uma rotina de irrigação mais eficiente.',
    category: 'Irrigação',
    brand: 'AgroSense',
    price: 679.9,
    images: [
      'assets/images/generated-products/product-024.webp',
      'assets/images/generated-product-views/product-024-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 47,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-025',
    title: 'Bomba Submersa Solar 750 W',
    description:
      'Bombeamento autônomo para poços e reservatórios com conjunto de painéis compatível.',
    category: 'Irrigação',
    brand: 'MultiGrão',
    price: 2199.9,
    images: [
      'assets/images/generated-products/product-025.webp',
      'assets/images/generated-product-views/product-025-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 28,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-026',
    title: 'Válvula Solenoide 1,5 polegada 24 V',
    description:
      'Acionamento confiável para automatizar setores de irrigação e reduzir desperdícios.',
    category: 'Irrigação',
    brand: 'SafraMax',
    price: 249.9,
    images: [
      'assets/images/generated-products/product-026.webp',
      'assets/images/generated-product-views/product-026-angle.jpg',
    ],
    rating: 4.5,
    weeklySales: 51,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-027',
    title: 'Kit de Microaspersão para Pomar 100 Plantas',
    description:
      'Conjunto completo para irrigação localizada de pomares com vazão regulável.',
    category: 'Irrigação',
    brand: 'AgroSense',
    price: 589.9,
    images: [
      'assets/images/generated-products/product-027.webp',
      'assets/images/generated-product-views/product-027-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 61,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-028',
    title: 'Medidor Digital de Vazão e Consumo',
    description:
      'Exibe vazão instantânea e volume acumulado para acompanhar o uso de água no campo.',
    category: 'Irrigação',
    brand: 'MultiGrão',
    price: 419.9,
    images: [
      'assets/images/generated-products/product-028.webp',
      'assets/images/generated-product-views/product-028-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 33,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-029',
    title: 'Cerca Elétrica Solar para Pastagem 30 km',
    description:
      'Eletrificador com alimentação solar, proteção contra surtos e indicador de funcionamento.',
    category: 'Pecuária',
    brand: 'AgroSense',
    price: 1199.9,
    images: [
      'assets/images/generated-products/product-029.webp',
      'assets/images/generated-product-views/product-029-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 57,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-030',
    title: 'Kit com 100 Brincos de Identificação Bovina',
    description:
      'Brincos numerados, resistentes e de aplicação rápida para controle individual do rebanho.',
    category: 'Pecuária',
    brand: 'MultiGrão',
    price: 159.9,
    images: [
      'assets/images/generated-products/product-030.webp',
      'assets/images/generated-product-views/product-030-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 83,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-031',
    title: 'Balança Eletrônica Portátil para Bovinos',
    description:
      'Indicador digital com barras de pesagem para acompanhar ganho de peso no manejo.',
    category: 'Pecuária',
    brand: 'AgroSense',
    price: 3999.9,
    images: [
      'assets/images/generated-products/product-031.webp',
      'assets/images/generated-product-views/product-031-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 18,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-032',
    title: 'Cocho Coberto para Sal Mineral 120 L',
    description:
      'Protege a suplementação da chuva e reduz perdas no fornecimento diário ao rebanho.',
    category: 'Pecuária',
    brand: 'MultiGrão',
    price: 549.9,
    images: [
      'assets/images/generated-products/product-032.webp',
      'assets/images/generated-product-views/product-032-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 45,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-033',
    title: 'Ordenhadeira Móvel Compacta 1 Conjunto',
    description:
      'Sistema móvel de ordenha com pulsador regulável e recipiente em aço inoxidável.',
    category: 'Pecuária',
    brand: 'AgroSense',
    price: 2899.9,
    images: [
      'assets/images/generated-products/product-033.webp',
      'assets/images/generated-product-views/product-033-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 21,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-034',
    title: 'Aplicador Universal de Medicamentos 50 ml',
    description:
      'Dosagem ajustável e empunhadura ergonômica para rotinas sanitárias do rebanho.',
    category: 'Pecuária',
    brand: 'SafraMax',
    price: 219.9,
    images: [
      'assets/images/generated-products/product-034.webp',
      'assets/images/generated-product-views/product-034-angle.jpg',
    ],
    rating: 4.5,
    weeklySales: 62,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-035',
    title: 'Ventilador para Galpão Rural 60 cm',
    description:
      'Alta vazão de ar para melhorar o conforto térmico em instalações de aves e bovinos.',
    category: 'Pecuária',
    brand: 'AgroSense',
    price: 899.9,
    images: [
      'assets/images/generated-products/product-035.webp',
      'assets/images/generated-product-views/product-035-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 29,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-036',
    title: 'Bebedouro Automático para Aves 20 Unidades',
    description:
      'Bebedouros pendulares com regulagem de nível para manter água limpa no aviário.',
    category: 'Pecuária',
    brand: 'MultiGrão',
    price: 279.9,
    images: [
      'assets/images/generated-products/product-036.webp',
      'assets/images/generated-product-views/product-036-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 74,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-037',
    title: 'Sementes de Soja de Alto Potencial 40 kg',
    description:
      'Cultivar de ciclo médio, alto vigor e boa adaptação a diferentes janelas de plantio.',
    category: 'Insumos',
    brand: 'Biomatrix',
    price: 429.9,
    images: [
      'assets/images/generated-products/product-037.webp',
      'assets/images/generated-product-views/product-037-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 72,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-038',
    title: 'Fertilizante Organomineral Premium 25 kg',
    description:
      'Combina matéria orgânica e nutrientes minerais para melhorar solo e desenvolvimento.',
    category: 'Insumos',
    brand: 'MultiGrão',
    price: 189.9,
    images: [
      'assets/images/generated-products/product-038.webp',
      'assets/images/generated-product-views/product-038-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 91,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-039',
    title: 'Inoculante para Soja e Feijão 5 Doses',
    description:
      'Formulação concentrada para favorecer a fixação biológica de nitrogênio nas sementes.',
    category: 'Insumos',
    brand: 'SafraMax',
    price: 79.9,
    images: [
      'assets/images/generated-products/product-039.webp',
      'assets/images/generated-product-views/product-039-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 104,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-040',
    title: 'Adubo Foliar Completo com Micronutrientes 5 L',
    description:
      'Nutrição foliar balanceada para apoiar o desenvolvimento vegetativo e a produtividade.',
    category: 'Insumos',
    brand: 'AgroSense',
    price: 112.43,
    originalPrice: 128.9,
    images: [
      'assets/images/generated-products/product-040.webp',
      'assets/images/generated-product-views/product-040-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 67,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-041',
    title: 'Substrato Profissional para Mudas 50 L',
    description:
      'Mistura leve e uniforme com boa retenção de água para bandejas, vasos e viveiros.',
    category: 'Insumos',
    brand: 'MultiGrão',
    price: 69.9,
    images: [
      'assets/images/generated-products/product-041.webp',
      'assets/images/generated-product-views/product-041-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 116,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-042',
    title: 'Calcário Dolomítico Filler 25 kg',
    description:
      'Corretivo de alta reatividade para ajuste da acidez e fornecimento de cálcio e magnésio.',
    category: 'Insumos',
    brand: 'MultiGrão',
    price: 54.9,
    images: [
      'assets/images/generated-products/product-042.webp',
      'assets/images/generated-product-views/product-042-angle.jpg',
    ],
    rating: 4.5,
    weeklySales: 88,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-043',
    title: 'Sementes de Feijão Carioca Selecionadas 20 kg',
    description:
      'Lote selecionado com boa uniformidade, sanidade e potencial produtivo.',
    category: 'Insumos',
    brand: 'Biomatrix',
    price: 299.9,
    images: [
      'assets/images/generated-products/product-043.webp',
      'assets/images/generated-product-views/product-043-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 64,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-044',
    title: 'Defensivo Biológico para Lagartas 1 L',
    description:
      'Solução biológica para manejo integrado de lagartas em diferentes culturas.',
    category: 'Insumos',
    brand: 'SafraMax',
    price: 239.9,
    images: [
      'assets/images/generated-products/product-044.webp',
      'assets/images/generated-product-views/product-044-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 53,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-045',
    title: 'Motosserra a Gasolina 45 cc Sabre 18 polegadas',
    description:
      'Motor robusto, sistema antivibração e freio de corrente para trabalhos rurais.',
    category: 'Ferramentas',
    brand: 'AgroSense',
    price: 1399.9,
    images: [
      'assets/images/generated-products/product-045.webp',
      'assets/images/generated-product-views/product-045-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 44,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-046',
    title: 'Pulverizador Costal a Bateria 20 L',
    description:
      'Aplicação contínua com pressão estável, bateria recarregável e lança ajustável.',
    category: 'Ferramentas',
    brand: 'SafraMax',
    price: 699.9,
    images: [
      'assets/images/generated-products/product-046.webp',
      'assets/images/generated-product-views/product-046-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 79,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-047',
    title: 'Cavadeira Articulada Reforçada 1,5 m',
    description:
      'Lâminas em aço temperado e cabos longos para abertura de covas com menos esforço.',
    category: 'Ferramentas',
    brand: 'MultiGrão',
    price: 169.9,
    images: [
      'assets/images/generated-products/product-047.webp',
      'assets/images/generated-product-views/product-047-angle.jpg',
    ],
    rating: 4.6,
    weeklySales: 71,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-048',
    title: 'Enxada Forjada com Cabo de Madeira 150 cm',
    description:
      'Ferramenta balanceada e resistente para capina, preparo de canteiros e manejo do solo.',
    category: 'Ferramentas',
    brand: 'MultiGrão',
    price: 94.9,
    images: [
      'assets/images/generated-products/product-048.webp',
      'assets/images/generated-product-views/product-048-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 109,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-049',
    title: 'Caixa de Ferramentas Rurais com 72 Peças',
    description:
      'Seleção de chaves, soquetes e alicates para manutenção diária de máquinas e estruturas.',
    category: 'Ferramentas',
    brand: 'AgroSense',
    price: 849.9,
    images: [
      'assets/images/generated-products/product-049.webp',
      'assets/images/generated-product-views/product-049-angle.jpg',
    ],
    rating: 4.9,
    weeklySales: 58,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-050',
    title: 'Lavadora de Alta Pressão Profissional 2200 W',
    description:
      'Limpeza intensa de equipamentos, pisos e instalações com regulagem de pressão.',
    category: 'Ferramentas',
    brand: 'AgroSense',
    price: 1199.9,
    images: [
      'assets/images/generated-products/product-050.webp',
      'assets/images/generated-product-views/product-050-angle.jpg',
    ],
    rating: 4.8,
    weeklySales: 49,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-051',
    title: 'Furadeira de Impacto sem Fio 20 V',
    description:
      'Motor sem escovas, duas baterias e mandril rápido para manutenções no campo.',
    category: 'Ferramentas',
    brand: 'SafraMax',
    price: 729.9,
    images: [
      'assets/images/generated-products/product-051.webp',
      'assets/images/generated-product-views/product-051-angle.jpg',
    ],
    rating: 4.7,
    weeklySales: 63,
    reviewCount: 0,
  },
  {
    catalogId: 'agro-052',
    title: 'Carretel Retrátil com Mangueira 30 m',
    description:
      'Recolhimento automático e suporte giratório para organizar lavagem e irrigação leve.',
    category: 'Ferramentas',
    brand: 'MultiGrão',
    price: 389.9,
    images: [
      'assets/images/generated-products/product-052.webp',
      'assets/images/generated-product-views/product-052-angle.jpg',
    ],
    rating: 4.5,
    weeklySales: 76,
    reviewCount: 0,
  },
];
