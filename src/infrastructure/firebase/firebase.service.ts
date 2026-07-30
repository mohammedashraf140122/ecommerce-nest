import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync } from 'fs';
import { isAbsolute, resolve } from 'path';
import * as admin from 'firebase-admin';

@Injectable()
export class FirebaseService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseService.name);
  private ready = false;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const configured =
      this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH') ||
      './firebase-service-account.json';
    const path = isAbsolute(configured)
      ? configured
      : resolve(process.cwd(), configured);

    if (!existsSync(path)) {
      this.logger.warn(
        `Firebase service account not found at ${path} — FCM disabled`,
      );
      return;
    }

    try {
      const cred = JSON.parse(readFileSync(path, 'utf8'));
      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert(cred),
        });
      }
      this.ready = true;
      this.logger.log(
        `Firebase Admin initialized (project: ${cred.project_id || 'unknown'})`,
      );
    } catch (err) {
      this.logger.error(`Failed to init Firebase: ${(err as Error).message}`);
    }
  }

  get isReady() {
    return this.ready;
  }

  async sendToTokens(
    tokens: string[],
    title: string,
    body: string,
    data: Record<string, string> = {},
  ): Promise<boolean> {
    if (!this.ready || !tokens.length) return false;

    const stringData = Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, String(v ?? '')]),
    );

    try {
      const result = await admin.messaging().sendEachForMulticast({
        tokens: [...new Set(tokens.filter(Boolean))],
        notification: { title, body },
        data: stringData,
      });
      if (result.failureCount > 0) {
        this.logger.warn(
          `FCM partial failure: ${result.failureCount}/${tokens.length}`,
        );
      }
      return result.successCount > 0;
    } catch (err) {
      this.logger.warn(`FCM send failed: ${(err as Error).message}`);
      return false;
    }
  }
}
