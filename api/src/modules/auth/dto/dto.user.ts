import { IsBoolean, IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginUserDto{
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @IsString()
    @MinLength(8)
    @IsNotEmpty() 
    password: string;

    @IsBoolean()
    remember: boolean;
}

export class RegisterUserDto{
    @IsString()
    @IsNotEmpty()
    name: string;
    
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @IsString()
    @MinLength(8)
    @IsNotEmpty() 
    password: string;
}

export class ResetPasswordDto{
    @IsString()
    @MinLength(8)
    @IsNotEmpty()
    password: string;
}

export class LoginAdmin{
    @IsString()
    @IsNotEmpty()
    username: string;

    @IsString()
    @MinLength(8)
    @IsNotEmpty()
    password: string;
}