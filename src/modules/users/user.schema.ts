import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { UserRole } from '../../common/enums';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, enum: UserRole, default: UserRole.CUSTOMER })
  role: UserRole;

  @Prop({ type: Types.ObjectId, ref: 'Seller', default: null })
  sellerId?: Types.ObjectId | null;

  @Prop({ type: [String], default: [] })
  fcmTokens: string[];

  @Prop({
    type: [
      {
        label: { type: String },
        line1: { type: String },
        city: { type: String },
        country: { type: String },
        phone: { type: String },
        isDefault: { type: Boolean },
      },
    ],
    default: [],
  })
  addresses: Array<{
    label?: string;
    line1: string;
    city: string;
    country: string;
    phone?: string;
    isDefault?: boolean;
  }>;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  emailVerified: boolean;

  @Prop({ type: String, default: null })
  emailVerifyToken?: string | null;

  @Prop({ type: String, default: null })
  passwordResetToken?: string | null;

  @Prop({ type: Date, default: null })
  passwordResetExpires?: Date | null;

  @Prop({ type: String, default: null })
  refreshTokenHash?: string | null;
}

export const UserSchema = SchemaFactory.createForClass(User);
