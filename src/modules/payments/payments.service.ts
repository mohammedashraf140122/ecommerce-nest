import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuthUser } from '../../common/decorators';
import { PaymentStatus, UserRole } from '../../common/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { Order } from '../orders/order.schema';
import { Payment } from './payment.schema';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly notifications: NotificationsService,
  ) {}

  listMine(userId: string) {
    return this.paymentModel
      .find({ customerId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 });
  }

  listAll() {
    return this.paymentModel.find().sort({ createdAt: -1 });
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

    await this.orderModel.findByIdAndUpdate(payment.orderId, {
      paymentStatus: PaymentStatus.PAID,
      status: 'PAID',
    });

    await this.notifications.notifyUser(
      payment.customerId,
      'Payment confirmed',
      `Payment ${payment._id} is paid`,
      { paymentId: payment._id.toString() },
    );

    return payment;
  }
}
