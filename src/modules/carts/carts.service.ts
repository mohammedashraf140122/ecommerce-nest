import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Cart } from './cart.schema';
import { Product } from '../products/product.schema';

@Injectable()
export class CartsService {
  constructor(
    @InjectModel(Cart.name) private readonly cartModel: Model<Cart>,
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
  ) {}

  async getOrCreate(userId: string) {
    const uid = new Types.ObjectId(userId);
    let cart = await this.cartModel.findOne({ userId: uid });
    if (!cart) {
      cart = await this.cartModel.create({
        userId: uid,
        items: [],
      });
    }
    return cart;
  }

  async get(userId: string) {
    return this.getOrCreate(userId);
  }

  async addItem(userId: string, productId: string, quantity: number) {
    const product = await this.productModel.findById(productId);
    if (!product || !product.isActive) {
      throw new NotFoundException('Product not found');
    }
    if (product.stock < quantity) {
      throw new BadRequestException('Insufficient stock');
    }

    const cart = await this.getOrCreate(userId);
    const existing = cart.items.find(
      (i) => i.productId.toString() === productId,
    );
    if (existing) {
      existing.quantity += quantity;
      existing.unitPrice = product.price;
    } else {
      cart.items.push({
        productId: product._id,
        sellerId: product.sellerId,
        quantity,
        unitPrice: product.price,
        title: product.title,
      } as any);
    }
    await cart.save();
    return cart;
  }

  async updateItem(userId: string, productId: string, quantity: number) {
    const cart = await this.getOrCreate(userId);
    const item = cart.items.find((i) => i.productId.toString() === productId);
    if (!item) throw new NotFoundException('Item not in cart');
    if (quantity <= 0) {
      cart.items = cart.items.filter(
        (i) => i.productId.toString() !== productId,
      ) as any;
    } else {
      item.quantity = quantity;
    }
    await cart.save();
    return cart;
  }

  async clear(userId: string) {
    const cart = await this.getOrCreate(userId);
    cart.items = [] as any;
    await cart.save();
    return cart;
  }
}
