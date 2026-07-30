import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, Roles } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { RegisterCustomerDto } from './dto/register-customer.dto';
import { RegisterSellerDto } from './dto/register-seller.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register/customer')
  registerCustomer(@Body() dto: RegisterCustomerDto) {
    return this.auth.registerCustomer(dto);
  }

  @Public()
  @Post('register/seller')
  registerSeller(@Body() dto: RegisterSellerDto) {
    return this.auth.registerSeller(dto);
  }

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @ApiBearerAuth()
  @Post('logout')
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.CUSTOMER)
  logout(@CurrentUser() user: AuthUser) {
    return this.auth.logout(user.userId);
  }
}
