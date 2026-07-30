import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { randomUUID } from 'crypto';
import { AuthUser, CurrentUser, Public, Roles } from '../../common/decorators';
import { UserRole } from '../../common/enums';
import { PaginationQueryDto } from '../../common/pagination';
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

class ProductListQuery extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  sellerId?: string;
}

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Public()
  @Get()
  list(@Query() query: ProductListQuery) {
    return this.products.listPublic(query);
  }

  @ApiBearerAuth()
  @Get('mine')
  @Roles(UserRole.SELLER)
  mine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.products.listMine(user.sellerId, query.page, query.limit);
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
  @Post(':id/images')
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @UseInterceptors(
    FilesInterceptor('files', 5, {
      storage: diskStorage({
        destination: './uploads',
        filename: (_req, file, cb) => {
          cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
          return cb(new Error('Only image uploads are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  uploadImages(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    const urls = (files || []).map((f) => `/uploads/${f.filename}`);
    return this.products.addImages(user, id, urls);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.products.remove(user, id);
  }
}
