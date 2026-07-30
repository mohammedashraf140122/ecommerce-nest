import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { UserRole, SellerStatus } from '../src/common/enums';
import { User } from '../src/modules/users/user.schema';
import { Seller } from '../src/modules/sellers/seller.schema';
import { Product } from '../src/modules/products/product.schema';

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const users = app.get<Model<User>>(getModelToken(User.name));
  const sellers = app.get<Model<Seller>>(getModelToken(Seller.name));
  const products = app.get<Model<Product>>(getModelToken(Product.name));

  await Promise.all([
    users.deleteMany({}),
    sellers.deleteMany({}),
    products.deleteMany({}),
  ]);

  const admin = await users.create({
    email: 'admin@ecommerce.local',
    name: 'Admin',
    passwordHash: await bcrypt.hash('Admin123!', 10),
    role: UserRole.ADMIN,
    emailVerified: true,
  });

  const sellerUser1 = await users.create({
    email: 'seller1@ecommerce.local',
    name: 'Seller One',
    passwordHash: await bcrypt.hash('Seller123!', 10),
    role: UserRole.SELLER,
    emailVerified: true,
  });
  const seller1 = await sellers.create({
    userId: sellerUser1._id,
    storeName: 'Store One',
    description: 'First seller',
    status: SellerStatus.APPROVED,
  });
  sellerUser1.sellerId = seller1._id;
  await sellerUser1.save();

  const sellerUser2 = await users.create({
    email: 'seller2@ecommerce.local',
    name: 'Seller Two',
    passwordHash: await bcrypt.hash('Seller123!', 10),
    role: UserRole.SELLER,
    emailVerified: true,
  });
  const seller2 = await sellers.create({
    userId: sellerUser2._id,
    storeName: 'Store Two',
    description: 'Second seller',
    status: SellerStatus.APPROVED,
  });
  sellerUser2.sellerId = seller2._id;
  await sellerUser2.save();

  await users.create({
    email: 'customer@ecommerce.local',
    name: 'Customer',
    passwordHash: await bcrypt.hash('Customer123!', 10),
    role: UserRole.CUSTOMER,
    emailVerified: true,
    addresses: [
      {
        label: 'Home',
        line1: '123 Main St',
        city: 'Cairo',
        country: 'EG',
        phone: '01000000000',
        isDefault: true,
      },
    ],
  });

  await products.insertMany([
    {
      sellerId: seller1._id,
      title: 'Wireless Headphones',
      description: 'From seller 1',
      price: 499,
      stock: 50,
      category: 'electronics',
    },
    {
      sellerId: seller2._id,
      title: 'Cotton T-Shirt',
      description: 'From seller 2',
      price: 149,
      stock: 100,
      category: 'fashion',
    },
  ]);

  console.log('Seed complete');
  console.log({
    admin: admin.email,
    sellers: [sellerUser1.email, sellerUser2.email],
    customer: 'customer@ecommerce.local',
  });

  await app.close();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
