import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { SellerStatus } from '../../common/enums';

export type SellerDocument = HydratedDocument<Seller>;

@Schema({ timestamps: true })
export class Seller {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  storeName: string;

  @Prop({ trim: true, default: '' })
  description: string;

  @Prop({
    required: true,
    enum: SellerStatus,
    default: SellerStatus.PENDING,
  })
  status: SellerStatus;
}

export const SellerSchema = SchemaFactory.createForClass(Seller);
