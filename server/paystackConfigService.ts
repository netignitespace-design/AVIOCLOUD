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

export function isUsablePaystackSecretKey(key: string | undefined | null): boolean {
  if (!key || typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (!trimmed || trimmed.includes('placeholder')) return false;
  return trimmed.startsWith('sk_test_') || trimmed.startsWith('sk_live_');
}

export function isUsablePaystackPublicKey(key: string | undefined | null): boolean {
  if (!key || typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (!trimmed || trimmed.includes('placeholder')) return false;
  return trimmed.startsWith('pk_test_') || trimmed.startsWith('pk_live_');
}

export function isPaystackKeyPairConsistent(
  publicKey: string | undefined | null,
  secretKey: string | undefined | null,
  declaredEnvironment?: string | null,
): boolean {
  if (!isUsablePaystackPublicKey(publicKey) || !isUsablePaystackSecretKey(secretKey)) return false;

  const publicMode = publicKey!.trim().startsWith('pk_live_') ? 'live' : 'test';
  const secretMode = secretKey!.trim().startsWith('sk_live_') ? 'live' : 'test';
  const declaredMode = String(declaredEnvironment || '').trim().toLowerCase();

  return publicMode === secretMode && (!declaredMode || declaredMode === publicMode);
}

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
      if (fs.existsSync(CONFIG_FILE_PATH)) {
        const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        this.config = { ...this.config, ...parsed };
      } else if (!process.env.VERCEL && process.env.NODE_ENV !== 'production') {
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
    } catch (err: any) {
      if (process.env.VERCEL || err?.code === 'EROFS' || err?.code === 'EACCES') {
        console.warn('Notice: Read-only filesystem prevents persisting paystack-config.json; configure PAYSTACK_* environment variables for persistent production settings.');
        return;
      }
      console.error('Error saving paystack config:', err);
    }
  }

  public getActiveCredentials(hostOrigin?: string): PaystackConfig & { webhookUrl: string } {
    const origin = hostOrigin || process.env.PUBLIC_URL || process.env.APP_URL || 'https://aviocloud.space';
    const webhookUrl = `${origin.replace(/\/$/, '')}/api/payments/webhook/paystack`;

    const isProd = process.env.NODE_ENV === 'production';
    const envPubKey = process.env.PAYSTACK_PUBLIC_KEY?.trim();
    const envSecretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    const envWebhookSec = process.env.PAYSTACK_WEBHOOK_SECRET?.trim();
    const envMode = (process.env.PAYSTACK_ENV || '').toLowerCase().trim();
    const envEnabled = (process.env.PAYSTACK_ENABLED || '').toLowerCase().trim();

    const rawPublicKey = envPubKey || (isProd ? '' : this.config.publicKey);
    const rawSecretKey = envSecretKey || (isProd ? '' : this.config.secretKey);
    const webhookSecret = envWebhookSec || (isProd ? '' : this.config.webhookSecret);

    const publicKey = isProd && !isUsablePaystackPublicKey(rawPublicKey) ? '' : rawPublicKey;
    const secretKey = isProd && !isUsablePaystackSecretKey(rawSecretKey) ? '' : rawSecretKey;

    const inferredEnv: PaystackEnvironment | undefined =
      publicKey.startsWith('pk_live_') && secretKey.startsWith('sk_live_')
        ? 'live'
        : publicKey.startsWith('pk_test_') && secretKey.startsWith('sk_test_')
          ? 'test'
          : undefined;

    const environment: PaystackEnvironment = inferredEnv || this.config.environment;
    const keyPairConsistent = isPaystackKeyPairConsistent(publicKey, secretKey, envMode);

    const enabled =
      envEnabled === 'false'
        ? false
        : envEnabled === 'true'
          ? isProd ? Boolean(this.config.enabled && keyPairConsistent) : true
          : isProd
            ? Boolean(this.config.enabled && keyPairConsistent)
            : this.config.enabled;

    return {
      ...this.config,
      enabled,
      environment,
      publicKey,
      secretKey,
      webhookSecret,
      webhookUrl,
    };
  }

  public updateCredentials(newConfig: Partial<PaystackConfig>): PaystackConfig {
    if (process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)) {
      throw new Error('Hosted Paystack credentials are managed through deployment environment variables and cannot be saved from this portal.');
    }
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
      keyPairConsistent: isPaystackKeyPairConsistent(
        creds.publicKey,
        creds.secretKey,
        process.env.PAYSTACK_ENV,
      ),
      publicKeyMasked: creds.publicKey ? `${creds.publicKey.substring(0, 10)}••••••••` : '',
      secretKeyMasked: mask(creds.secretKey, 7),
      webhookSecretMasked: mask(creds.webhookSecret, 6),
      hasSecretKey: Boolean(creds.secretKey),
      hasPublicKey: Boolean(creds.publicKey),
      hasWebhookSecret: Boolean(creds.webhookSecret),
      webhookUrl: creds.webhookUrl,
      updatedAt: creds.updatedAt || new Date().toISOString(),
      managedExternally: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
    };
  }
}

export const paystackConfigService = new PaystackConfigService();
