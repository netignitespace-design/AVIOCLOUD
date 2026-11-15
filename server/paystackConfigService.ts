import fs from 'fs';
import path from 'path';

export type PaystackEnvironment = 'test' | 'live';

export interface PaystackConfig {
  enabled: boolean;
  environment: PaystackEnvironment;
  publicKey: string;
  secretKey: string;
  webhookSecret: string;
  webhookUrl?: string;
  updatedAt?: string;
}

const CONFIG_FILE_PATH = path.resolve(process.cwd(), 'server/data/paystack-config.json');

class PaystackConfigService {
  private config: PaystackConfig = {
    enabled: true,
    environment: 'test',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || 'pk_test_aviocloud_placeholder',
    secretKey: process.env.PAYSTACK_SECRET_KEY || 'sk_test_aviocloud_placeholder',
    webhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET || '',
    updatedAt: new Date().toISOString(),
  };

  constructor() {
    this.loadConfig();
  }

  private loadConfig(): void {
    try {
      const dir = path.dirname(CONFIG_FILE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(CONFIG_FILE_PATH)) {
        const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        this.config = { ...this.config, ...parsed };
      } else {
        this.saveConfig();
      }
    } catch (err) {
      console.warn('Notice: Could not load server/data/paystack-config.json, using defaults:', err);
    }
  }

  public saveConfig(): void {
    try {
      const dir = path.dirname(CONFIG_FILE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      this.config.updatedAt = new Date().toISOString();
      fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(this.config, null, 2), 'utf8');
    } catch (err) {
      console.error('Error saving paystack config:', err);
    }
  }

  public getActiveCredentials(hostOrigin?: string): PaystackConfig & { webhookUrl: string } {
    const origin = hostOrigin || process.env.PUBLIC_URL || 'https://aviocloud.space';
    const webhookUrl = `${origin.replace(/\/$/, '')}/api/payments/webhook/paystack`;

    const envPubKey = process.env.PAYSTACK_PUBLIC_KEY;
    const envSecretKey = process.env.PAYSTACK_SECRET_KEY;
    const envWebhookSec = process.env.PAYSTACK_WEBHOOK_SECRET;

    return {
      ...this.config,
      publicKey: envPubKey || this.config.publicKey,
      secretKey: envSecretKey || this.config.secretKey,
      webhookSecret: envWebhookSec || this.config.webhookSecret,
      webhookUrl,
    };
  }

  public updateCredentials(newConfig: Partial<PaystackConfig>): PaystackConfig {
    this.config = {
      ...this.config,
      ...newConfig,
      updatedAt: new Date().toISOString(),
    };
    this.saveConfig();
    return this.config;
  }

  public getMaskedAdminConfig(hostOrigin?: string) {
    const creds = this.getActiveCredentials(hostOrigin);
    const mask = (str: string, prefixLen: number = 7) => {
      if (!str) return '';
      if (str.length <= prefixLen) return '••••••••';
      return `${str.substring(0, prefixLen)}••••••••${str.slice(-4)}`;
    };

    return {
      enabled: creds.enabled,
      environment: creds.environment,
      publicKeyMasked: creds.publicKey ? `${creds.publicKey.substring(0, 10)}••••••••` : '',
      secretKeyMasked: mask(creds.secretKey, 7),
      webhookSecretMasked: mask(creds.webhookSecret, 6),
      hasSecretKey: Boolean(creds.secretKey),
      hasPublicKey: Boolean(creds.publicKey),
      hasWebhookSecret: Boolean(creds.webhookSecret),
      webhookUrl: creds.webhookUrl,
      updatedAt: creds.updatedAt || new Date().toISOString(),
    };
  }
}

export const paystackConfigService = new PaystackConfigService();
