import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsMongoId, IsNumber, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { CartsService } from './carts.service';

class AddCartItemDto {
  @IsMongoId()
  productId: string;

  @IsNumber()
  @Min(1)
  quantity: number;
}

class UpdateQtyDto {
  @IsNumber()
  @Min(0)
  quantity: number;
}

@ApiTags('carts')
@ApiBearerAuth()
@Controller('cart')
@Roles(UserRole.CUSTOMER)
export class CartsController {
  constructor(private readonly carts: CartsService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.carts.get(user.userId);
  }

  @Post('items')
  add(@CurrentUser() user: AuthUser, @Body() dto: AddCartItemDto) {
    return this.carts.addItem(user.userId, dto.productId, dto.quantity);
  }

  @Patch('items/:productId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('productId') productId: string,
    @Body() dto: UpdateQtyDto,
  ) {
    return this.carts.updateItem(user.userId, productId, dto.quantity);
  }

  @Delete()
  clear(@CurrentUser() user: AuthUser) {
    return this.carts.clear(user.userId);
  }
}
