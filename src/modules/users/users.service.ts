import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthUser } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { User } from './user.schema';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

  async me(userId: string) {
    const user = await this.userModel
      .findById(userId)
      .select('-passwordHash -refreshTokenHash')
      .lean();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async list() {
    return this.userModel
      .find()
      .select('-passwordHash -refreshTokenHash')
      .lean();
  }

  async setActive(id: string, isActive: boolean) {
    const user = await this.userModel
      .findByIdAndUpdate(id, { isActive }, { new: true })
      .select('-passwordHash -refreshTokenHash');
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async addFcmToken(userId: string, token: string) {
    await this.userModel.findByIdAndUpdate(userId, {
      $addToSet: { fcmTokens: token },
    });
    return { success: true };
  }

  async addAddress(
    userId: string,
    address: {
      label?: string;
      line1: string;
      city: string;
      country: string;
      phone?: string;
      isDefault?: boolean;
    },
  ) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    if (address.isDefault) {
      user.addresses.forEach((a) => (a.isDefault = false));
    }
    user.addresses.push(address as any);
    await user.save();
    return user.addresses;
  }

  assertSelfOrAdmin(actor: AuthUser, userId: string) {
    if (actor.role !== UserRole.ADMIN && actor.userId !== userId) {
      throw new ForbiddenException();
    }
  }
}
