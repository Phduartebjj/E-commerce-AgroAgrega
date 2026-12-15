import 'dotenv/config';
import mongoose, { Model } from 'mongoose';
import { Product, ProductSchema } from '../modules/products/schemas/product.schema.js';
import { User, UserSchema } from '../modules/users/schemas/user.schema.js';
import { Order, OrderSchema } from '../modules/orders/schemas/order.schema.js';
import { Review, ReviewSchema } from '../modules/reviews/schemas/review.schema.js';
import { Question, QuestionSchema } from '../modules/questions/schemas/question.schema.js';
import { Coupon, CouponSchema } from '../modules/coupons/schemas/coupon.schema.js';
import { Cart, CartSchema } from '../modules/carts/schemas/cart.schema.js';

type ExplainNode = {
  stage?: string;
  inputStage?: ExplainNode;
  inputStages?: ExplainNode[];
  queryPlanner?: { winningPlan?: ExplainNode };
  executionStats?: {
    executionStages?: ExplainNode;
    totalDocsExamined?: number;
    nReturned?: number;
  };
};

const objectId = new mongoose.Types.ObjectId();

function containsStage(node: ExplainNode | undefined, stage: string): boolean {
  if (!node) return false;
  return (
    node.stage === stage ||
    containsStage(node.inputStage, stage) ||
    (node.inputStages ?? []).some((child) => containsStage(child, stage))
  );
}

function hasCollectionScan(explain: ExplainNode): boolean {
  return (
    containsStage(explain.queryPlanner?.winningPlan, 'COLLSCAN') ||
    containsStage(explain.executionStats?.executionStages, 'COLLSCAN')
  );
}

async function explain(
  name: string,
  query: { explain: (verbosity: 'executionStats') => Promise<unknown> },
) {
  const result = (await query.explain('executionStats')) as ExplainNode;
  const plan = result.queryPlanner?.winningPlan?.stage ?? 'unknown';
  const examined = result.executionStats?.totalDocsExamined ?? 'unknown';
  const returned = result.executionStats?.nReturned ?? 'unknown';
  console.log(`${name}: ${plan}; totalDocsExamined=${examined}; nReturned=${returned}`);

  if (hasCollectionScan(result)) {
    throw new Error(`${name} usou COLLSCAN; proponha/adicione um índice no schema.`);
  }
}

async function assertNoDuplicateIndexes(
  name: string,
  model: Model<unknown>,
) {
  const indexes = await model.collection.listIndexes().toArray();
  const seen = new Set<string>();

  for (const index of indexes) {
    const key = JSON.stringify(index.key);
    if (seen.has(key)) throw new Error(`${name} possui índice duplicado: ${key}`);
    seen.add(key);
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('A verificação de índices só pode rodar fora de produção.');
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Defina MONGODB_URI no .env.');

  await mongoose.connect(uri);

  try {
    const productModel = mongoose.model(Product.name, ProductSchema);
    const userModel = mongoose.model(User.name, UserSchema);
    const orderModel = mongoose.model(Order.name, OrderSchema);
    const reviewModel = mongoose.model(Review.name, ReviewSchema);
    const questionModel = mongoose.model(Question.name, QuestionSchema);
    const couponModel = mongoose.model(Coupon.name, CouponSchema);
    const cartModel = mongoose.model(Cart.name, CartSchema);

    await explain(
      'products: busca + categoria + preço',
      productModel
        .find({
          active: true,
          category: 'Ferramentas',
          $text: { $search: 'bomba' },
        })
        .sort({ priceCents: 1 })
        .limit(20),
    );
    await explain(
      'products: detalhe',
      productModel.find({ _id: objectId, active: true }),
    );
    await explain(
      'orders: meus pedidos',
      orderModel.find({ userId: objectId }).sort({ createdAt: -1 }),
    );
    await explain(
      'orders: admin por status',
      orderModel.find({ status: 'PENDING' }).sort({ createdAt: -1 }),
    );
    await explain(
      'reviews: por produto',
      reviewModel.find({ productId: objectId }).sort({ createdAt: -1 }),
    );
    await explain(
      'questions: por produto',
      questionModel.find({ productId: objectId }).sort({ createdAt: -1 }),
    );
    await explain('users: login por e-mail', userModel.find({ email: 'check@example.com' }));

    await Promise.all([
      assertNoDuplicateIndexes('products', productModel),
      assertNoDuplicateIndexes('users', userModel),
      assertNoDuplicateIndexes('orders', orderModel),
      assertNoDuplicateIndexes('reviews', reviewModel),
      assertNoDuplicateIndexes('questions', questionModel),
      assertNoDuplicateIndexes('coupons', couponModel),
      assertNoDuplicateIndexes('carts', cartModel),
    ]);

    console.log('Índices verificados: sem COLLSCAN e sem chaves duplicadas.');
  } finally {
    await mongoose.disconnect();
  }
}

await main();
