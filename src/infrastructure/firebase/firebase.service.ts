import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync } from 'fs';
import * as admin from 'firebase-admin';

@Injectable()
export class FirebaseService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseService.name);
  private ready = false;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const path = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH');
    if (!path || !existsSync(path)) {
      this.logger.warn(
        'Firebase service account not found — FCM disabled until you add the JSON file',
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
      this.logger.log('Firebase Admin initialized');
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

    try {
      await admin.messaging().sendEachForMulticast({
        tokens,
        notification: { title, body },
        data,
      });
      return true;
    } catch (err) {
      this.logger.warn(`FCM send failed: ${(err as Error).message}`);
      return false;
    }
  }
}
