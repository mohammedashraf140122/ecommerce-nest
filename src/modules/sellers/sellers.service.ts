import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SellerStatus } from '../../common/enums';
import { Seller } from './seller.schema';
import { User } from '../users/user.schema';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class SellersService {
  constructor(
    @InjectModel(Seller.name) private readonly sellerModel: Model<Seller>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly notifications: NotificationsService,
  ) {}

  list(status?: SellerStatus) {
    const filter = status ? { status } : {};
    return this.sellerModel.find(filter).populate('userId', 'email name').lean();
  }

  async approve(id: string) {
    const seller = await this.sellerModel.findByIdAndUpdate(
      id,
      { status: SellerStatus.APPROVED },
      { new: true },
    );
    if (!seller) throw new NotFoundException('Seller not found');
    await this.notifications.notifyUser(
      seller.userId,
      'Seller approved',
      'Your store is approved. You can log in and manage products.',
      { sellerId: seller._id.toString() },
    );
    return seller;
  }

  async suspend(id: string) {
    const seller = await this.sellerModel.findByIdAndUpdate(
      id,
      { status: SellerStatus.SUSPENDED },
      { new: true },
    );
    if (!seller) throw new NotFoundException('Seller not found');
    return seller;
  }

  async me(sellerId?: string) {
    if (!sellerId) throw new NotFoundException('No seller profile');
    const seller = await this.sellerModel.findById(sellerId).lean();
    if (!seller) throw new NotFoundException('Seller not found');
    return seller;
  }
}
