import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuthUser } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { paginate, paginatedResult } from '../../common/pagination';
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

  async listPublic(query: {
    q?: string;
    category?: string;
    sellerId?: string;
    page?: number;
    limit?: number;
  }) {
    const p = paginate(query.page, query.limit);
    const filter: any = { isActive: true };
    if (query.category) filter.category = query.category;
    if (query.sellerId) filter.sellerId = query.sellerId;
    if (query.q) filter.$text = { $search: query.q };
    const [data, total] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(p.skip)
        .limit(p.limit)
        .lean(),
      this.productModel.countDocuments(filter),
    ]);
    return paginatedResult(data, total, p.page, p.limit);
  }

  async listMine(sellerId?: string, page = 1, limit = 20) {
    if (!sellerId) throw new ForbiddenException('Seller profile required');
    const p = paginate(page, limit);
    const filter = { sellerId };
    const [data, total] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(p.skip)
        .limit(p.limit)
        .lean(),
      this.productModel.countDocuments(filter),
    ]);
    return paginatedResult(data, total, p.page, p.limit);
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

  async addImages(user: AuthUser, id: string, urls: string[]) {
    const product = await this.productModel.findById(id);
    if (!product) throw new NotFoundException('Product not found');
    this.assertOwnerOrAdmin(user, product.sellerId.toString());
    product.images = [...(product.images || []), ...urls];
    await product.save();
    return product;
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
