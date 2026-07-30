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
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../common/enums';
import { paginate, paginatedResult } from '../../common/pagination';
import { Cart } from '../carts/cart.schema';
import { Product } from '../products/product.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { Seller } from '../sellers/seller.schema';
import { Order } from './order.schema';
import { PaymentsService } from '../payments/payments.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Cart.name) private readonly cartModel: Model<Cart>,
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    @InjectModel(Seller.name) private readonly sellerModel: Model<Seller>,
    private readonly notifications: NotificationsService,
    private readonly paymentsService: PaymentsService,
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

    const reserved: Array<{ productId: Types.ObjectId; quantity: number }> =
      [];
    const items: Array<{
      productId: Types.ObjectId;
      sellerId: Types.ObjectId;
      title: string;
      quantity: number;
      unitPrice: number;
      status: OrderItemStatus;
    }> = [];
    let totalAmount = 0;

    try {
      for (const item of cart.items) {
        const product = await this.productModel.findOneAndUpdate(
          {
            _id: item.productId,
            isActive: true,
            stock: { $gte: item.quantity },
          },
          { $inc: { stock: -item.quantity } },
          { new: true },
        );

        if (!product) {
          throw new BadRequestException(
            `Insufficient stock or unavailable: ${item.title}`,
          );
        }

        reserved.push({ productId: product._id, quantity: item.quantity });
        items.push({
          productId: product._id,
          sellerId: product.sellerId,
          title: product.title,
          quantity: item.quantity,
          unitPrice: product.price,
          status: OrderItemStatus.PENDING,
        });
        totalAmount += product.price * item.quantity;
      }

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
        paymentStatus: PaymentStatus.PENDING,
        shippingAddress: input.shippingAddress,
      });

      const payment = await this.paymentsService.createForOrder({
        orderId: order._id,
        customerId: order.customerId,
        amount: totalAmount,
        method: input.paymentMethod,
      });

      if (
        input.paymentMethod === PaymentMethod.ONLINE &&
        payment.status === PaymentStatus.PAID
      ) {
        order.paymentStatus = PaymentStatus.PAID;
        order.status = OrderStatus.PAID;
        order.items.forEach((i) => (i.status = OrderItemStatus.PROCESSING));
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
    } catch (err) {
      for (const r of reserved) {
        await this.productModel.updateOne(
          { _id: r.productId },
          { $inc: { stock: r.quantity } },
        );
      }
      throw err;
    }
  }

  async listForCustomer(userId: string, page = 1, limit = 20) {
    const p = paginate(page, limit);
    const filter = { customerId: new Types.ObjectId(userId) };
    const [data, total] = await Promise.all([
      this.orderModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(p.skip)
        .limit(p.limit),
      this.orderModel.countDocuments(filter),
    ]);
    return paginatedResult(data, total, p.page, p.limit);
  }

  async listAll(page = 1, limit = 20) {
    const p = paginate(page, limit);
    const [data, total] = await Promise.all([
      this.orderModel.find().sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
      this.orderModel.countDocuments(),
    ]);
    return paginatedResult(data, total, p.page, p.limit);
  }

  async listForSeller(sellerId?: string, page = 1, limit = 20) {
    if (!sellerId) throw new ForbiddenException('Seller profile required');
    const p = paginate(page, limit);
    const filter = { 'items.sellerId': new Types.ObjectId(sellerId) };
    const [data, total] = await Promise.all([
      this.orderModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(p.skip)
        .limit(p.limit),
      this.orderModel.countDocuments(filter),
    ]);
    return paginatedResult(data, total, p.page, p.limit);
  }

  async get(user: AuthUser, id: string) {
    const order = await this.orderModel.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    this.assertCanView(user, order);
    if (user.role === UserRole.SELLER) {
      return {
        ...order.toObject(),
        items: order.items.filter(
          (i) => i.sellerId.toString() === user.sellerId,
        ),
      };
    }
    return order;
  }

  async updateStatus(user: AuthUser, id: string, status: OrderStatus) {
    const order = await this.orderModel.findById(id);
    if (!order) throw new NotFoundException('Order not found');

    if (user.role === UserRole.SELLER) {
      throw new BadRequestException(
        'Sellers must use PATCH /orders/:id/items/status for their items',
      );
    }
    if (user.role !== UserRole.ADMIN) throw new ForbiddenException();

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

  async updateSellerItemsStatus(
    user: AuthUser,
    id: string,
    status: OrderItemStatus,
  ) {
    if (user.role !== UserRole.SELLER || !user.sellerId) {
      throw new ForbiddenException();
    }
    const allowed = [
      OrderItemStatus.PROCESSING,
      OrderItemStatus.SHIPPED,
      OrderItemStatus.DELIVERED,
      OrderItemStatus.CANCELLED,
    ];
    if (!allowed.includes(status)) {
      throw new BadRequestException('Invalid item status');
    }

    const order = await this.orderModel.findById(id);
    if (!order) throw new NotFoundException('Order not found');

    let touched = 0;
    for (const item of order.items) {
      if (item.sellerId.toString() === user.sellerId) {
        item.status = status;
        touched += 1;
      }
    }
    if (!touched) throw new ForbiddenException('Not your order items');

    order.status = this.deriveOrderStatus(order.items);
    await order.save();

    await this.notifications.notifyUser(
      order.customerId,
      'Order items updated',
      `Seller updated items to ${status}`,
      { orderId: order._id.toString(), status },
    );

    return order;
  }

  private deriveOrderStatus(items: Order['items']): OrderStatus {
    if (items.every((i) => i.status === OrderItemStatus.CANCELLED)) {
      return OrderStatus.CANCELLED;
    }
    if (items.every((i) => i.status === OrderItemStatus.DELIVERED)) {
      return OrderStatus.DELIVERED;
    }
    if (items.some((i) => i.status === OrderItemStatus.SHIPPED)) {
      return OrderStatus.SHIPPED;
    }
    if (items.some((i) => i.status === OrderItemStatus.PROCESSING)) {
      return OrderStatus.PROCESSING;
    }
    return OrderStatus.PENDING;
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
