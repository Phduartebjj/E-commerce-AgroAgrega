import bcrypt from 'bcryptjs';
import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { HydratedDocument, Model } from 'mongoose';
import { User } from '../users/schemas/user.schema.js';
import type { LoginDto, RegisterDto } from './dto/auth.dto.js';
import type { JwtPayload } from '@common/interfaces/jwt-payload.interface.js';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { createHash, randomBytes } from 'node:crypto';
import { EmailService } from '../email/email.service.js';

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly googleOAuthClient = new OAuth2Client();
  private readonly logger = new Logger(AuthService.name);
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  async loginWithGoogle(idToken: string) {
    const googleClientId = this.configService.get<string>('GOOGLE_CLIENT_ID');

    if (!googleClientId) {
      throw new ServiceUnavailableException(
        'Não foi possível entrar com sua conta Google no momento. Tente novamente mais tarde ou utilize outra forma de acesso.',
      );
    }

    const ticket = await this.googleOAuthClient
      .verifyIdToken({
        idToken,
        audience: googleClientId,
      })
      .catch(() => {
        throw new UnauthorizedException('Token Google inválido ou expirado.');
      });

    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      throw new UnauthorizedException(
        'Token Google inválido ou sem e-mail verificado.',
      );
    }

    const email = payload.email.trim().toLowerCase();

    const googleUser = await this.userModel
      .findOne({ googleId: payload.sub })
      .exec();

    if (googleUser) {
      return this.buildAuthResponse(googleUser);
    }

    const existingUser = await this.userModel.findOne({ email }).exec();

    if (existingUser) {
      throw new ConflictException(
        'Já existe uma conta com este e-mail. Entre pelo método de acesso original.',
      );
    }

    const name =
      payload.name?.trim() || payload.given_name?.trim() || email.split('@')[0];

    try {
      const user = await this.userModel.create({
        name,
        email,
        googleId: payload.sub,
      });

      return this.buildAuthResponse(user);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        const concurrentUser = await this.userModel
          .findOne({ googleId: payload.sub })
          .exec();

        if (concurrentUser) {
          return this.buildAuthResponse(concurrentUser);
        }

        throw new ConflictException(
          'Não foi possível criar a conta Google com este e-mail.',
        );
      }

      throw error;
    }
  }
  async forgotPassword(email: string) {
    const response = {
      message:
        'Se o e-mail estiver cadastrado, você receberá instruções para redefinir sua senha.',
    };

    const user = await this.userModel.findOne({ email }).select('_id').exec();

    if (!user) {
      return response;
    }

    const token = randomBytes(32).toString('hex');

    const tokenHash = createHash('sha256').update(token).digest('hex');

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const result = await this.userModel
      .updateOne(
        { _id: user._id },
        {
          $set: {
            passwordReset: {
              tokenHash,
              expiresAt,
            },
          },
        },
      )
      .exec();

    if (result.matchedCount !== 1) {
      return response;
    }

    const [frontendUrl] =
      this.configService.getOrThrow<string[]>('FRONTEND_URL');

    const siteUrl =
      this.configService.get<string>('FRONTEND_PUBLIC_URL') ?? frontendUrl;
    const siteBase = siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`;
    const resetUrl = new URL('reset-password', siteBase);

    resetUrl.hash = new URLSearchParams({ token }).toString();

    try {
      await this.emailService.sendPasswordReset(email, resetUrl.toString());
    } catch {
      this.logger.error('Não foi possível enviar o e-mail de recuperação.');

      try {
        await this.userModel
          .updateOne(
            {
              _id: user._id,
              'passwordReset.tokenHash': tokenHash,
            },
            {
              $unset: { passwordReset: 1 },
            },
          )
          .exec();
      } catch {
        this.logger.error(
          'Não foi possível invalidar o token após falha no envio.',
        );
      }
    }

    return response;
  }
  async resetPassword(token: string, password: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    const now = new Date();

    const user = await this.userModel
      .findOne({
        'passwordReset.tokenHash': tokenHash,
        'passwordReset.expiresAt': { $gt: now },
      })
      .select('_id')
      .exec();

    if (!user) {
      throw new BadRequestException('Token de recuperação inválido.');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await this.userModel
      .updateOne(
        {
          _id: user._id,
          'passwordReset.tokenHash': tokenHash,
          'passwordReset.expiresAt': { $gt: new Date() },
        },
        {
          $set: { passwordHash },
          $unset: {
            passwordReset: 1,
            refreshTokenHash: 1,
            refreshTokenExpiresAt: 1,
          },
        },
      )
      .exec();

    if (result.matchedCount !== 1) {
      throw new BadRequestException('Token de recuperação inválido.');
    }

    return {
      message: 'Senha redefinida com sucesso.',
    };
  }

  async register(dto: RegisterDto) {
    const existingUser = await this.userModel.findOne({ email: dto.email });

    if (existingUser) {
      throw new ConflictException('E-mail já cadastrado.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    try {
      const user = await this.userModel.create({
        name: dto.name,
        email: dto.email,
        passwordHash,
      });

      return this.buildAuthResponse(user);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException('E-mail já cadastrado.');
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.userModel
      .findOne({ email: dto.email })
      .select('+passwordHash')
      .exec();

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Credenciais inválidas.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciais inválidas.');
    }

    return this.buildAuthResponse(user);
  }

  async me(userId: string) {
    const user = await this.userModel
      .findById(userId)
      .select('-passwordHash +avatarPhoto')
      .lean()
      .exec();

    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado.');
    }

    return user;
  }
  async refresh(refreshToken: string | undefined) {
    if (!refreshToken || !/^[a-f0-9]{64}$/.test(refreshToken)) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }

    const now = new Date();
    const currentHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    const user = await this.userModel
      .findOne({
        refreshTokenHash: currentHash,
        refreshTokenExpiresAt: { $gt: now },
      })
      .select('+refreshTokenHash +refreshTokenExpiresAt')
      .exec();

    if (!user) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    const nextRefreshToken = randomBytes(32).toString('hex');
    const nextRefreshTokenHash = createHash('sha256')
      .update(nextRefreshToken)
      .digest('hex');
    const nextExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

    const result = await this.userModel
      .updateOne(
        {
          _id: user._id,
          refreshTokenHash: currentHash,
          refreshTokenExpiresAt: { $gt: now },
        },
        {
          $set: {
            refreshTokenHash: nextRefreshTokenHash,
            refreshTokenExpiresAt: nextExpiresAt,
          },
        },
      )
      .exec();

    if (result.matchedCount !== 1) {
      throw new UnauthorizedException('Sessão inválida ou já renovada.');
    }

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarPreset: user.avatarPreset,
      },
    };
  }

  async logout(refreshToken: string | undefined) {
    if (refreshToken && /^[a-f0-9]{64}$/.test(refreshToken)) {
      const tokenHash = createHash('sha256')
        .update(refreshToken)
        .digest('hex');

      await this.userModel
        .updateOne(
          { refreshTokenHash: tokenHash },
          {
            $unset: {
              refreshTokenHash: 1,
              refreshTokenExpiresAt: 1,
            },
          },
        )
        .exec();
    }

    return { message: 'Logout realizado com sucesso.' };
  }

  private async buildAuthResponse(user: HydratedDocument<User>) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    const refreshToken = randomBytes(32).toString('hex');
    const refreshTokenHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');
    const refreshTokenExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_TTL_MS,
    );

    const result = await this.userModel
      .updateOne(
        { _id: user._id ?? user.id },
        {
          $set: {
            refreshTokenHash,
            refreshTokenExpiresAt,
          },
        },
      )
      .exec();

    if (result.matchedCount !== 1) {
      throw new InternalServerErrorException(
        'Não foi possível criar a sessão.',
      );
    }

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarPreset: user.avatarPreset,
      },
    };
  }
}
