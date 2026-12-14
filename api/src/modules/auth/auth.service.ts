import bcrypt from 'bcryptjs';
import {
  Injectable,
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

@Injectable()
export class AuthService {
  private readonly googleOAuthClient = new OAuth2Client();
  private readonly logger = new Logger(AuthService.name);
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) { }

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

    const [frontendUrl] = this.configService.getOrThrow<string[]>('FRONTEND_URL');

    const resetUrl = new URL(
      '/reset-password',
      frontendUrl,
    );

    resetUrl.searchParams.set('token', token);

    if (this.configService.get<string>('NODE_ENV') !== 'production') {
      this.logger.log(
        `[EMAIL SIMULADO]\nDestinatário: ${email}\nLink: ${resetUrl.toString()}`,
      );
    } else {
      this.logger.warn(
        'Recuperação solicitada, mas o provedor de e-mail real ainda não está configurado.',
      );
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
          $unset: { passwordReset: 1 },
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
      .select('-passwordHash -avatarPhoto')
      .lean()
      .exec();

    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado.');
    }

    return user;
  }
  private async buildAuthResponse(user: HydratedDocument<User>) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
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
