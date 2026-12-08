import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module.js';
import { Coupon } from '../../modules/coupons/schemas/coupon.schema.js';
import { Model } from 'mongoose';
import { getModelToken } from '@nestjs/mongoose';
import { SEED_COUPONS } from './data/coupons.data.js';
import { User } from '../../modules/users/schemas/user.schema.js';
import { SEED_PRODUCTS } from './data/products.data.js';
import { toProductDocument } from './mappers/product.mapper.js';
import { Product } from '../../modules/products/schemas/product.schema.js';
import bcrypt from 'bcryptjs';

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    await app.close();
    throw new Error(
      'Defina SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD no arquivo .env',
    );
  }

  const couponModel = app.get<Model<Coupon>>(getModelToken(Coupon.name));

  const userModel = app.get<Model<User>>(getModelToken(User.name));

  const productModel: Model<Product> = app.get(getModelToken(Product.name));

  for (const coupon of SEED_COUPONS) {
    await couponModel.updateOne(
      { code: coupon.code },
      { $set: coupon },
      { upsert: true, runValidators: true },
    );
  }

  const seller = await userModel.findOneAndUpdate(
    { email: 'loja@agroagrega.com' },
    {
      $set: {
        email: 'loja@agroagrega.com',
        name: 'AgroAgrega',
        role: 'SELLER',
      },
    },
    { upsert: true, runValidators: true, returnDocument: 'after' },
  );

  if (!seller) throw new Error('Falha ao criar o vendedor');

  await userModel.updateOne(
    { email: adminEmail },
    {
      $set: { name: 'Admin AgroAgrega', role: 'ADMIN' },
      $setOnInsert: { passwordHash: await bcrypt.hash(adminPassword, 10) },
    },
    { upsert: true, runValidators: true },
  );

  for (const product of SEED_PRODUCTS) {
    const doc = toProductDocument(product, seller._id);
    await productModel.updateOne(
      { title: doc.title, sellerId: doc.sellerId },
      { $set: doc, $setOnInsert: { stock: 50 } },
      { upsert: true, runValidators: true },
    );
  }

  const totalCoupon = await couponModel.countDocuments();
  const totalUsers = await userModel.countDocuments();
  const totalProducts = await productModel.countDocuments();

  console.log(`Total coupons in the database: ${totalCoupon}`);
  console.log(`Total products in the database: ${totalProducts}`);
  console.log(`Total users in the database: ${totalUsers}`);
  await app.close();
}

await seed();
