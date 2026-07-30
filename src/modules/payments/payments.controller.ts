import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, Roles } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { PaginationQueryDto } from '../../common/pagination';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @ApiBearerAuth()
  @Get('me')
  @Roles(UserRole.CUSTOMER)
  mine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.payments.listMine(user.userId, query.page, query.limit);
  }

  @ApiBearerAuth()
  @Get()
  @Roles(UserRole.ADMIN)
  all(@Query() query: PaginationQueryDto) {
    return this.payments.listAll(query.page, query.limit);
  }

  @ApiBearerAuth()
  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.CUSTOMER)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.payments.get(user, id);
  }

  @ApiBearerAuth()
  @Patch(':id/mark-paid')
  @Roles(UserRole.ADMIN)
  markPaid(@Param('id') id: string) {
    return this.payments.markPaid(id);
  }

  @Public()
  @Post('webhook/stripe')
  stripeWebhook(
    @Req() req: any,
    @Headers('stripe-signature') signature: string,
  ) {
    const raw =
      req.rawBody ||
      (Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {})));
    return this.payments.handleStripeWebhook(raw, signature);
  }
}
