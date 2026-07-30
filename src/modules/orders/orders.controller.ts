import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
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
import {
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  UserRole,
} from '../../common/enums';
import { PaginationQueryDto } from '../../common/pagination';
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

class ItemStatusDto {
  @IsEnum(OrderItemStatus)
  status: OrderItemStatus;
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
  mine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.orders.listForCustomer(user.userId, query.page, query.limit);
  }

  @Get('seller')
  @Roles(UserRole.SELLER)
  sellerOrders(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.orders.listForSeller(user.sellerId, query.page, query.limit);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  all(@Query() query: PaginationQueryDto) {
    return this.orders.listAll(query.page, query.limit);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.CUSTOMER)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.orders.get(user, id);
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN)
  status(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: StatusDto,
  ) {
    return this.orders.updateStatus(user, id, dto.status);
  }

  @Patch(':id/items/status')
  @Roles(UserRole.SELLER)
  itemStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ItemStatusDto,
  ) {
    return this.orders.updateSellerItemsStatus(user, id, dto.status);
  }
}
