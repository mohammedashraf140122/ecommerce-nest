import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Roles } from '../../common/decorators';
import { SellerStatus, UserRole } from '../../common/enums';
import { SellersService } from './sellers.service';

@ApiTags('sellers')
@ApiBearerAuth()
@Controller('sellers')
export class SellersController {
  constructor(private readonly sellers: SellersService) {}

  @Get('me')
  @Roles(UserRole.SELLER)
  me(@CurrentUser() user: AuthUser) {
    return this.sellers.me(user.sellerId);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  list(@Query('status') status?: SellerStatus) {
    return this.sellers.list(status);
  }

  @Patch(':id/approve')
  @Roles(UserRole.ADMIN)
  approve(@Param('id') id: string) {
    return this.sellers.approve(id);
  }

  @Patch(':id/suspend')
  @Roles(UserRole.ADMIN)
  suspend(@Param('id') id: string) {
    return this.sellers.suspend(id);
  }
}
