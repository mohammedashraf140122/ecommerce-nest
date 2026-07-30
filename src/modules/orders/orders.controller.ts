import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AuthUser, CurrentUser, Roles } from '../../common/decorators';
import { OrderStatus, PaymentMethod, UserRole } from '../../common/enums';
import { OrdersService } from './orders.service';

class ShippingAddressDto {
  @IsString()
  @MinLength(3)
  line1: string;

  @IsString()
  city: string;

  @IsString()
  country: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

class CheckoutDto {
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress: ShippingAddressDto;
}

class StatusDto {
  @IsEnum(OrderStatus)
  status: OrderStatus;
}

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('checkout')
  @Roles(UserRole.CUSTOMER)
  checkout(@CurrentUser() user: AuthUser, @Body() dto: CheckoutDto) {
    return this.orders.checkout(user, dto);
  }

  @Get('me')
  @Roles(UserRole.CUSTOMER)
  mine(@CurrentUser() user: AuthUser) {
    return this.orders.listForCustomer(user.userId);
  }

  @Get('seller')
  @Roles(UserRole.SELLER)
  sellerOrders(@CurrentUser() user: AuthUser) {
    return this.orders.listForSeller(user.sellerId);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  all() {
    return this.orders.listAll();
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.CUSTOMER)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.orders.get(user, id);
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  status(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: StatusDto,
  ) {
    return this.orders.updateStatus(user, id, dto.status);
  }
}
