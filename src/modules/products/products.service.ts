import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuthUser } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { Product } from './product.schema';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
  ) {}

  create(user: AuthUser, data: Partial<Product>) {
    if (!user.sellerId) throw new ForbiddenException('Seller profile required');
    return this.productModel.create({
      ...data,
      sellerId: new Types.ObjectId(user.sellerId),
    });
  }

  listPublic(query: { q?: string; category?: string; sellerId?: string }) {
    const filter: any = { isActive: true };
    if (query.category) filter.category = query.category;
    if (query.sellerId) filter.sellerId = query.sellerId;
    if (query.q) filter.$text = { $search: query.q };
    return this.productModel.find(filter).sort({ createdAt: -1 }).lean();
  }

  listMine(sellerId?: string) {
    if (!sellerId) throw new ForbiddenException('Seller profile required');
    return this.productModel.find({ sellerId }).sort({ createdAt: -1 }).lean();
  }

  async get(id: string) {
    const product = await this.productModel.findById(id).lean();
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async update(user: AuthUser, id: string, data: Partial<Product>) {
    const product = await this.productModel.findById(id);
    if (!product) throw new NotFoundException('Product not found');
    this.assertOwnerOrAdmin(user, product.sellerId.toString());
    Object.assign(product, data);
    await product.save();
    return product;
  }

  async adjustStock(user: AuthUser, id: string, stock: number) {
    return this.update(user, id, { stock });
  }

  async remove(user: AuthUser, id: string) {
    const product = await this.productModel.findById(id);
    if (!product) throw new NotFoundException('Product not found');
    this.assertOwnerOrAdmin(user, product.sellerId.toString());
    product.isActive = false;
    await product.save();
    return { success: true };
  }

  private assertOwnerOrAdmin(user: AuthUser, sellerId: string) {
    if (user.role === UserRole.ADMIN) return;
    if (user.role !== UserRole.SELLER || user.sellerId !== sellerId) {
      throw new ForbiddenException('Not your product');
    }
  }
}
