import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FirebaseService } from '../../infrastructure/firebase/firebase.service';
import { Notification } from './notification.schema';
import { User } from '../users/user.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<Notification>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly firebase: FirebaseService,
  ) {}

  async notifyUser(
    userId: string | Types.ObjectId,
    title: string,
    body: string,
    data: Record<string, string> = {},
  ) {
    const uid = new Types.ObjectId(userId.toString());
    const user = await this.userModel.findById(uid).lean();
    const fcmSent = user?.fcmTokens?.length
      ? await this.firebase.sendToTokens(user.fcmTokens, title, body, data)
      : false;

    return this.notificationModel.create({
      userId: uid,
      title,
      body,
      data,
      fcmSent,
    });
  }

  async listForUser(userId: string) {
    return this.notificationModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
  }

  async markRead(userId: string, id: string) {
    return this.notificationModel.findOneAndUpdate(
      { _id: id, userId: new Types.ObjectId(userId) },
      { read: true },
      { new: true },
    );
  }
}
