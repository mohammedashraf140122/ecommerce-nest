import { Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Roles } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('me')
  @Roles(UserRole.CUSTOMER)
  mine(@CurrentUser() user: AuthUser) {
    return this.payments.listMine(user.userId);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  all() {
    return this.payments.listAll();
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.CUSTOMER)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.payments.get(user, id);
  }

  @Patch(':id/mark-paid')
  @Roles(UserRole.ADMIN)
  markPaid(@Param('id') id: string) {
    return this.payments.markPaid(id);
  }
}
