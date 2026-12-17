import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type { Env } from '../../config/env.js';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly configService: ConfigService<Env, true>,
  ) {}

  async sendPasswordReset(email: string, resetUrl: string): Promise<void> {
    const apiKey = this.configService.get('RESEND_API_KEY', {
      infer: true,
    });
    const from = this.configService.get('EMAIL_FROM', {
      infer: true,
    });
    const nodeEnv = this.configService.get('NODE_ENV', {
      infer: true,
    });

    if (!apiKey || !from) {
      if (nodeEnv !== 'production') {
        this.logger.log(
          `[EMAIL SIMULADO]\nDestinatário: ${email}\nLink: ${resetUrl}`,
        );
        return;
      }

      throw new ServiceUnavailableException(
        'Serviço de e-mail não configurado.',
      );
    }

    const resend = new Resend(apiKey);
    const safeUrl = resetUrl
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;');

    const { error } = await resend.emails.send({
      from,
      to: email,
      subject: 'Recuperação de senha - AgroAgrega',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #24352b;">
          <h2>Recuperação de senha</h2>
          <p>Recebemos uma solicitação para redefinir a senha da sua conta AgroAgrega.</p>
          <p>
            <a href="${safeUrl}" style="display: inline-block; padding: 12px 20px; background: #1b563f; color: #ffffff; text-decoration: none; border-radius: 6px;">
              Criar nova senha
            </a>
          </p>
          <p>Este link expira em 15 minutos e pode ser utilizado apenas uma vez.</p>
          <p>Se você não solicitou a recuperação, ignore este e-mail.</p>
          <p style="font-size: 12px; color: #66736b;">AgroAgrega</p>
        </div>
      `,
      text: [
        'Recuperação de senha - AgroAgrega',
        '',
        'Recebemos uma solicitação para redefinir sua senha.',
        `Acesse o link: ${resetUrl}`,
        '',
        'Este link expira em 15 minutos e pode ser utilizado apenas uma vez.',
        'Se você não solicitou a recuperação, ignore este e-mail.',
      ].join('\n'),
    });

    if (error) {
      this.logger.error(
        `Falha no envio de recuperação pelo Resend: ${error.message}`,
      );
      throw new Error('Não foi possível enviar o e-mail de recuperação.');
    }
  }
}
