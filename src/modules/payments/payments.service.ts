import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import Stripe from 'stripe';
import { AuthUser } from '../../common/decorators';
import {
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../common/enums';
import { paginate, paginatedResult } from '../../common/pagination';
import { NotificationsService } from '../notifications/notifications.service';
import { Order } from '../orders/order.schema';
import { Payment } from './payment.schema';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private stripe: Stripe | null = null;

  constructor(
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    if (key) {
      this.stripe = new Stripe(key);
      this.logger.log('Stripe enabled');
    } else {
      this.logger.warn('STRIPE_SECRET_KEY missing — online payments use mock mode');
    }
  }

  async createForOrder(input: {
    orderId: Types.ObjectId;
    customerId: Types.ObjectId;
    amount: number;
    method: PaymentMethod;
  }) {
    if (input.method === PaymentMethod.COD) {
      return this.paymentModel.create({
        ...input,
        status: PaymentStatus.PENDING,
        providerRef: null,
      });
    }

    if (this.stripe) {
      const intent = await this.stripe.paymentIntents.create({
        amount: Math.round(input.amount * 100),
        currency: this.config.get('STRIPE_CURRENCY', 'usd'),
        metadata: { orderId: input.orderId.toString() },
        automatic_payment_methods: { enabled: true },
      });

      return this.paymentModel.create({
        ...input,
        status: PaymentStatus.PENDING,
        providerRef: intent.id,
      });
    }

    // Mock online success for local/dev without Stripe keys
    return this.paymentModel.create({
      ...input,
      status: PaymentStatus.PAID,
      providerRef: `mock_${input.orderId.toString()}`,
    });
  }

  listMine(userId: string, page = 1, limit = 20) {
    const p = paginate(page, limit);
    const filter = { customerId: new Types.ObjectId(userId) };
    return Promise.all([
      this.paymentModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(p.skip)
        .limit(p.limit),
      this.paymentModel.countDocuments(filter),
    ]).then(([data, total]) => paginatedResult(data, total, p.page, p.limit));
  }

  listAll(page = 1, limit = 20) {
    const p = paginate(page, limit);
    return Promise.all([
      this.paymentModel.find().sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
      this.paymentModel.countDocuments(),
    ]).then(([data, total]) => paginatedResult(data, total, p.page, p.limit));
  }

  async get(user: AuthUser, id: string) {
    const payment = await this.paymentModel.findById(id);
    if (!payment) throw new NotFoundException('Payment not found');
    if (
      user.role !== UserRole.ADMIN &&
      payment.customerId.toString() !== user.userId
    ) {
      throw new ForbiddenException();
    }
    return payment;
  }

  async markPaid(id: string) {
    const payment = await this.paymentModel.findById(id);
    if (!payment) throw new NotFoundException('Payment not found');
    payment.status = PaymentStatus.PAID;
    await payment.save();

    const order = await this.orderModel.findById(payment.orderId);
    if (order) {
      order.paymentStatus = PaymentStatus.PAID;
      order.status = OrderStatus.PAID;
      order.items.forEach((i) => {
        if (i.status === OrderItemStatus.PENDING) {
          i.status = OrderItemStatus.PROCESSING;
        }
      });
      await order.save();
    }

    await this.notifications.notifyUser(
      payment.customerId,
      'Payment confirmed',
      `Payment ${payment._id} is paid`,
      { paymentId: payment._id.toString() },
    );

    return payment;
  }

  async handleStripeWebhook(rawBody: Buffer, signature: string) {
    if (!this.stripe) {
      throw new NotFoundException('Stripe is not configured');
    }
    const secret = this.config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET');
    const event = this.stripe.webhooks.constructEvent(
      rawBody,
      signature,
      secret,
    );

    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object as Stripe.PaymentIntent;
      const payment = await this.paymentModel.findOne({
        providerRef: intent.id,
      });
      if (payment && payment.status !== PaymentStatus.PAID) {
        await this.markPaid(payment._id.toString());
      }
    }

    return { received: true };
  }
}
