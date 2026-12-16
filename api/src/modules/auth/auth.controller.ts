import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { AuthService } from './auth.service.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import {
  loginSchema,
  registerSchema,
  googleLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  type LoginDto,
  type RegisterDto,
  type GoogleLoginDto,
  type ForgotPasswordDto,
  type ResetPasswordDto,
} from './dto/auth.dto.js';

import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import type { JwtPayload } from '@common/interfaces/jwt-payload.interface.js';
import { Throttle } from '@nestjs/throttler';

const LOGIN_THROTTLE = { default: { ttl: 60_000, limit: 5 } };

const REFRESH_COOKIE_NAME = 'agro_refresh';
const REFRESH_COOKIE_PATH = '/api/v1/auth';
const REFRESH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setRefreshCookie(response: Response, refreshToken: string): void {
    const productionOptions =
      process.env.NODE_ENV === 'production'
        ? '; Secure; SameSite=None; Partitioned'
        : '; SameSite=Lax';

    response.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=${refreshToken}; Max-Age=${REFRESH_COOKIE_MAX_AGE}; Path=${REFRESH_COOKIE_PATH}; HttpOnly${productionOptions}`,
    );
  }

  private clearRefreshCookie(response: Response): void {
    const productionOptions =
      process.env.NODE_ENV === 'production'
        ? '; Secure; SameSite=None; Partitioned'
        : '; SameSite=Lax';

    response.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=${REFRESH_COOKIE_PATH}; HttpOnly${productionOptions}`,
    );
  }

  private getRefreshToken(cookieHeader?: string): string | undefined {
    const prefix = `${REFRESH_COOKIE_NAME}=`;

    const cookie = cookieHeader
      ?.split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith(prefix));

    return cookie?.slice(prefix.length);
  }

  @Throttle(LOGIN_THROTTLE)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { refreshToken, ...session } = await this.authService.login(dto);
    this.setRefreshCookie(response, refreshToken);
    return session;
  }

  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { refreshToken, ...session } = await this.authService.register(dto);
    this.setRefreshCookie(response, refreshToken);
    return session;
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  async loginWithGoogle(
    @Body(new ZodValidationPipe(googleLoginSchema)) dto: GoogleLoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { refreshToken, ...session } =
      await this.authService.loginWithGoogle(dto.idToken);

    this.setRefreshCookie(response, refreshToken);
    return session;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { refreshToken, ...session } = await this.authService.refresh(
      this.getRefreshToken(cookieHeader),
    );

    this.setRefreshCookie(response, refreshToken);
    return session;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.logout(
      this.getRefreshToken(cookieHeader),
    );

    this.clearRefreshCookie(response);
    return result;
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema))
    dto: ForgotPasswordDto,
  ) {
    return this.authService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema))
    dto: ResetPasswordDto,
  ) {
    return this.authService.resetPassword(dto.token, dto.password);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload) {
    return this.authService.me(user.sub);
  }
}
