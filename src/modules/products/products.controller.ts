import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import { AuthUser, CurrentUser, Public, Roles } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { ProductsService } from './products.service';

class CreateProductDto {
  @IsString()
  @MinLength(2)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(0)
  price: number;

  @IsNumber()
  @Min(0)
  stock: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  images?: string[];
}

class UpdateProductDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsArray()
  images?: string[];
}

class StockDto {
  @IsNumber()
  @Min(0)
  stock: number;
}

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Public()
  @Get()
  list(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('sellerId') sellerId?: string,
  ) {
    return this.products.listPublic({ q, category, sellerId });
  }

  @ApiBearerAuth()
  @Get('mine')
  @Roles(UserRole.SELLER)
  mine(@CurrentUser() user: AuthUser) {
    return this.products.listMine(user.sellerId);
  }

  @Public()
  @Get(':id')
  get(@Param('id') id: string) {
    return this.products.get(id);
  }

  @ApiBearerAuth()
  @Post()
  @Roles(UserRole.SELLER)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.products.create(user, dto);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(user, id, dto);
  }

  @ApiBearerAuth()
  @Patch(':id/stock')
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  stock(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: StockDto,
  ) {
    return this.products.adjustStock(user, id, dto.stock);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.products.remove(user, id);
  }
}
