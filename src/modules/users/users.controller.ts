import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { UsersService } from './users.service';

class FcmTokenDto {
  @IsString()
  @MinLength(10)
  token: string;
}

class AddressDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsString()
  line1: string;

  @IsString()
  city: string;

  @IsString()
  country: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

class SetActiveDto {
  @IsBoolean()
  isActive: boolean;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.CUSTOMER)
  me(@CurrentUser() user: AuthUser) {
    return this.users.me(user.userId);
  }

  @Post('me/fcm-token')
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.CUSTOMER)
  fcm(@CurrentUser() user: AuthUser, @Body() dto: FcmTokenDto) {
    return this.users.addFcmToken(user.userId, dto.token);
  }

  @Post('me/addresses')
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN, UserRole.SELLER)
  addAddress(@CurrentUser() user: AuthUser, @Body() dto: AddressDto) {
    return this.users.addAddress(user.userId, dto);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  list() {
    return this.users.list();
  }

  @Patch(':id/active')
  @Roles(UserRole.ADMIN)
  setActive(@Param('id') id: string, @Body() dto: SetActiveDto) {
    return this.users.setActive(id, dto.isActive);
  }
}
