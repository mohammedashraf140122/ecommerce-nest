import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterSellerDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsString()
  @MinLength(2)
  storeName: string;

  @IsOptional()
  @IsString()
  description?: string;
}
