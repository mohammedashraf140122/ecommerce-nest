import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { UserRole, SellerStatus } from '../../common/enums';
import { User } from '../users/user.schema';
import { Seller } from '../sellers/seller.schema';
import { RegisterCustomerDto } from './dto/register-customer.dto';
import { RegisterSellerDto } from './dto/register-seller.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Seller.name) private readonly sellerModel: Model<Seller>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async registerCustomer(dto: RegisterCustomerDto) {
    await this.ensureEmailFree(dto.email);
    const user = await this.userModel.create({
      email: dto.email.toLowerCase(),
      name: dto.name,
      passwordHash: await bcrypt.hash(dto.password, 10),
      role: UserRole.CUSTOMER,
    });
    return this.issueTokens(user);
  }

  async registerSeller(dto: RegisterSellerDto) {
    await this.ensureEmailFree(dto.email);
    const user = await this.userModel.create({
      email: dto.email.toLowerCase(),
      name: dto.name,
      passwordHash: await bcrypt.hash(dto.password, 10),
      role: UserRole.SELLER,
    });
    const seller = await this.sellerModel.create({
      userId: user._id,
      storeName: dto.storeName,
      description: dto.description ?? '',
      status: SellerStatus.PENDING,
    });
    user.sellerId = seller._id;
    await user.save();
    return {
      ...(await this.issueTokens(user)),
      sellerStatus: seller.status,
      message: 'Seller registered — waiting for admin approval',
    };
  }

  async login(dto: LoginDto) {
    const user = await this.userModel.findOne({
      email: dto.email.toLowerCase(),
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('Account disabled');
    }
    if (user.role === UserRole.SELLER) {
      const seller = await this.sellerModel.findById(user.sellerId);
      if (!seller || seller.status !== SellerStatus.APPROVED) {
        throw new UnauthorizedException(
          'Seller account is not approved yet',
        );
      }
    }
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwt.verify(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      const user = await this.userModel.findById(payload.sub);
      if (!user?.refreshTokenHash) {
        throw new UnauthorizedException();
      }
      const ok = await bcrypt.compare(refreshToken, user.refreshTokenHash);
      if (!ok) throw new UnauthorizedException();
      return this.issueTokens(user);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(userId: string) {
    await this.userModel.findByIdAndUpdate(userId, {
      refreshTokenHash: null,
    });
    return { success: true };
  }

  private async ensureEmailFree(email: string) {
    const exists = await this.userModel.exists({
      email: email.toLowerCase(),
    });
    if (exists) throw new ConflictException('Email already registered');
  }

  private async issueTokens(user: User & { _id: any }) {
    const payload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      sellerId: user.sellerId?.toString(),
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: this.config.get('JWT_ACCESS_TTL', '15m'),
    });
    const refreshToken = await this.jwt.signAsync(
      { sub: user._id.toString() },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get('JWT_REFRESH_TTL', '7d'),
      },
    );
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
    await this.userModel.findByIdAndUpdate(user._id, { refreshTokenHash });
    return {
      accessToken,
      refreshToken,
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        sellerId: user.sellerId?.toString() ?? null,
      },
    };
  }
}
