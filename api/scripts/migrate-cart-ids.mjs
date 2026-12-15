import { pathToFileURL } from 'node:url';
import mongoose, { Types } from 'mongoose';

// Use native collections so Mongoose does not cast the legacy values before comparison.
export async function migrateCartIds(db) {
  const carts = db.collection('carts');
  const owners = new Set();
  const changes = [];
  for await (const cart of carts.find(
    {},
    { projection: { userId: 1, items: 1 } },
  )) {
    const { _id, userId, items } = cart;
    if (
      !mongoose.isObjectIdOrHexString(userId) ||
      !Array.isArray(items) ||
      items.some((item) => !mongoose.isObjectIdOrHexString(item.productId))
    ) {
      throw new Error(
        'Carrinho com identificador ou itens inválidos. Nenhum dado alterado.',
      );
    }
    const owner = new Types.ObjectId(userId);
    if (owners.has(owner.toHexString())) {
      throw new Error(
        'Carrinhos duplicados para a mesma conta. Nenhum dado alterado.',
      );
    }
    owners.add(owner.toHexString());

    const fields = {};
    if (typeof userId === 'string') fields.userId = owner;
    items.forEach(({ productId }, index) => {
      if (typeof productId === 'string') {
        fields[`items.${index}.productId`] = new Types.ObjectId(productId);
      }
    });
    if (Object.keys(fields).length)
      changes.push({ filter: { _id, userId, items }, fields });
  }

  for (const { filter, fields } of changes) {
    const result = await carts.updateOne(filter, { $set: fields });
    if (!result.matchedCount)
      throw new Error(
        'Carrinho alterado durante a migração. Execute novamente.',
      );
  }
  const coupon = await db
    .collection('coupons')
    .updateOne(
      { code: 'AGRO20', membersOnly: { $ne: true } },
      { $set: { membersOnly: true } },
    );
  return { carts: changes.length, coupons: coupon.modifiedCount };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI ausente.');
  const connection = await mongoose
    .createConnection(process.env.MONGODB_URI)
    .asPromise();
  try {
    console.log(await migrateCartIds(connection.db));
  } finally {
    await connection.close();
  }
}
