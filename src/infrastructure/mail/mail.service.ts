import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.config.get('SMTP_PORT') || 587),
        secure: false,
        auth: {
          user: this.config.get<string>('SMTP_USER'),
          pass: this.config.get<string>('SMTP_PASS'),
        },
      });
    }
  }

  async send(to: string, subject: string, text: string, html?: string) {
    const from =
      this.config.get<string>('MAIL_FROM') || 'noreply@ecommerce.local';

    if (!this.transporter) {
      this.logger.log(`[mail:dev] to=${to} subject=${subject} text=${text}`);
      return { queued: false, logged: true };
    }

    await this.transporter.sendMail({ from, to, subject, text, html });
    return { queued: true };
  }
}
