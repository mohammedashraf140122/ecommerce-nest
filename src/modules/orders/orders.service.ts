import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuthUser } from '../../common/decorators';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../common/enums';
import { Cart } from '../carts/cart.schema';
import { Product } from '../products/product.schema';
import { Payment } from '../payments/payment.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { Seller } from '../sellers/seller.schema';
import { Order } from './order.schema';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Cart.name) private readonly cartModel: Model<Cart>,
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Seller.name) private readonly sellerModel: Model<Seller>,
    private readonly notifications: NotificationsService,
  ) {}

  async checkout(
    user: AuthUser,
    input: {
      paymentMethod: PaymentMethod;
      shippingAddress: {
        line1: string;
        city: string;
        country: string;
        phone?: string;
      };
    },
  ) {
    const cart = await this.cartModel.findOne({
      userId: new Types.ObjectId(user.userId),
    });
    if (!cart?.items?.length) {
      throw new BadRequestException('Cart is empty');
    }

    const items: Array<{
      productId: Types.ObjectId;
      sellerId: Types.ObjectId;
      title: string;
      quantity: number;
      unitPrice: number;
    }> = [];
    let totalAmount = 0;

    for (const item of cart.items) {
      const product = await this.productModel.findById(item.productId);
      if (!product || !product.isActive) {
        throw new BadRequestException(`Product unavailable: ${item.title}`);
      }
      if (product.stock < item.quantity) {
        throw new BadRequestException(`Insufficient stock for ${product.title}`);
      }
      product.stock -= item.quantity;
      await product.save();

      items.push({
        productId: product._id,
        sellerId: product.sellerId,
        title: product.title,
        quantity: item.quantity,
        unitPrice: product.price,
      });
      totalAmount += product.price * item.quantity;
    }

    const paymentStatus =
      input.paymentMethod === PaymentMethod.COD
        ? PaymentStatus.PENDING
        : PaymentStatus.PENDING;
    const orderStatus =
      input.paymentMethod === PaymentMethod.ONLINE
        ? OrderStatus.PENDING
        : OrderStatus.PROCESSING;

    const order = await this.orderModel.create({
      customerId: new Types.ObjectId(user.userId),
      items,
      totalAmount,
      status: orderStatus,
      paymentMethod: input.paymentMethod,
      paymentStatus,
      shippingAddress: input.shippingAddress,
    });

    const payment = await this.paymentModel.create({
      orderId: order._id,
      customerId: order.customerId,
      amount: totalAmount,
      method: input.paymentMethod,
      status:
        input.paymentMethod === PaymentMethod.ONLINE
          ? PaymentStatus.PAID
          : PaymentStatus.PENDING,
      providerRef:
        input.paymentMethod === PaymentMethod.ONLINE
          ? `mock_${order._id.toString()}`
          : null,
    });

    if (input.paymentMethod === PaymentMethod.ONLINE) {
      order.paymentStatus = PaymentStatus.PAID;
      order.status = OrderStatus.PAID;
    }
    order.paymentId = payment._id;
    await order.save();

    cart.items = [] as any;
    await cart.save();

    await this.notifications.notifyUser(
      user.userId,
      'Order placed',
      `Order ${order._id} total ${totalAmount}`,
      { orderId: order._id.toString() },
    );

    const sellerIds = [...new Set(items.map((i) => i.sellerId.toString()))];
    for (const sellerId of sellerIds) {
      const seller = await this.sellerModel.findById(sellerId);
      if (seller) {
        await this.notifications.notifyUser(
          seller.userId,
          'New order',
          `You have new items in order ${order._id}`,
          { orderId: order._id.toString() },
        );
      }
    }

    return { order, payment };
  }

  async listForCustomer(userId: string) {
    return this.orderModel
      .find({ customerId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 });
  }

  async listAll() {
    return this.orderModel.find().sort({ createdAt: -1 });
  }

  async listForSeller(sellerId?: string) {
    if (!sellerId) throw new ForbiddenException('Seller profile required');
    return this.orderModel
      .find({ 'items.sellerId': new Types.ObjectId(sellerId) })
      .sort({ createdAt: -1 });
  }

  async get(user: AuthUser, id: string) {
    const order = await this.orderModel.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    this.assertCanView(user, order);
    return order;
  }

  async updateStatus(user: AuthUser, id: string, status: OrderStatus) {
    const order = await this.orderModel.findById(id);
    if (!order) throw new NotFoundException('Order not found');

    if (user.role === UserRole.SELLER) {
      const hasItem = order.items.some(
        (i) => i.sellerId.toString() === user.sellerId,
      );
      if (!hasItem) throw new ForbiddenException('Not your order');
      const allowed = [
        OrderStatus.PROCESSING,
        OrderStatus.SHIPPED,
        OrderStatus.DELIVERED,
      ];
      if (!allowed.includes(status)) {
        throw new BadRequestException('Seller cannot set this status');
      }
    } else if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException();
    }

    order.status = status;
    await order.save();

    await this.notifications.notifyUser(
      order.customerId,
      'Order updated',
      `Order status is now ${status}`,
      { orderId: order._id.toString(), status },
    );

    return order;
  }

  private assertCanView(user: AuthUser, order: Order) {
    if (user.role === UserRole.ADMIN) return;
    if (
      user.role === UserRole.CUSTOMER &&
      order.customerId.toString() === user.userId
    ) {
      return;
    }
    if (
      user.role === UserRole.SELLER &&
      order.items.some((i) => i.sellerId.toString() === user.sellerId)
    ) {
      return;
    }
    throw new ForbiddenException();
  }
}
