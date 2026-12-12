export function createProductsRepository(database) {
  const collection = database.collection('products');

  return {
    async findAll() {
      const documents = await collection.find({}, { projection: { _id: 0 } }).toArray();
      return documents.map(withoutMongoId);
    },

    async findById(id) {
      const document = await collection.findOne({ id }, { projection: { _id: 0 } });
      return document ? withoutMongoId(document) : undefined;
    },

    async seedIfEmpty(products) {
      await collection.createIndex({ id: 1 }, { unique: true });
      if (await collection.countDocuments() > 0 || products.length === 0) return 0;

      const documents = products.map(withoutMongoId);
      const result = await collection.insertMany(documents);
      return result.insertedCount;
    },
  };
}

export function createInMemoryProductsRepository(products) {
  const documents = products.map(withoutMongoId);

  return {
    async findAll() {
      return documents.map((product) => ({ ...product }));
    },

    async findById(id) {
      const product = documents.find((item) => item.id === id);
      return product ? { ...product } : undefined;
    },
  };
}

function withoutMongoId(document) {
  const { _id, ...product } = document;
  return product;
}
