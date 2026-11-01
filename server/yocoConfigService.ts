import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type YocoEnvironment = 'test' | 'live';
export type YocoGatewayStatus = 'connected' | 'not_configured' | 'error' | 'disconnected';

export interface YocoConnectionTestResult {
  timestamp: string;
  success: boolean;
  environment: YocoEnvironment;
  httpStatus?: number;
  message: string;
}

export interface YocoActivityRecord {
  timestamp: string;
  eventType?: string;
  amountCents?: number;
  invoiceNumber?: string;
  status: string;
}

export interface YocoStoredConfig {
  environment: YocoEnvironment;
  enabled: boolean;
  status: YocoGatewayStatus;
  testSecretKey: string;
  testPublicKey: string;
  testWebhookSecret: string;
  liveSecretKey: string;
  livePublicKey: string;
  liveWebhookSecret: string;
  lastConnectionTest: YocoConnectionTestResult | null;
  lastWebhookReceived: YocoActivityRecord | null;
  lastPaymentActivity: YocoActivityRecord | null;
  updatedAt: string;
}

export interface YocoPublicConfig {
  environment: YocoEnvironment;
  enabled: boolean;
  status: YocoGatewayStatus;
  testSecretKeyMasked: string;
  testPublicKeyMasked: string;
  testWebhookSecretMasked: string;
  liveSecretKeyMasked: string;
  livePublicKeyMasked: string;
  liveWebhookSecretMasked: string;
  hasTestSecretKey: boolean;
  hasTestPublicKey: boolean;
  hasTestWebhookSecret: boolean;
  hasLiveSecretKey: boolean;
  hasLivePublicKey: boolean;
  hasLiveWebhookSecret: boolean;
  lastConnectionTest: YocoConnectionTestResult | null;
  lastWebhookReceived: YocoActivityRecord | null;
  lastPaymentActivity: YocoActivityRecord | null;
  webhookUrl: string;
  updatedAt: string;
}

const CONFIG_FILE_PATH = path.resolve(process.cwd(), 'server/data/yoco-config.json');

class YocoConfigService {
  private config: YocoStoredConfig;

  constructor() {
    this.config = this.loadConfig();
  }

  private maskSecret(val: string | undefined): string {
    if (!val || val.trim().length === 0) return '';
    const trimmed = val.trim();
    if (trimmed.length <= 8) return '••••••••';
    const prefix = trimmed.slice(0, Math.min(8, Math.floor(trimmed.length / 3)));
    const suffix = trimmed.slice(-4);
    return `${prefix}••••••••${suffix}`;
  }

  private loadConfig(): YocoStoredConfig {
    // 1. Initial defaults from process.env if available
    const envSecret = process.env.YOCO_SECRET_KEY || '';
    const envPublic = process.env.YOCO_PUBLIC_KEY || '';
    const envWebhook = process.env.YOCO_WEBHOOK_SECRET || '';
    const isLiveEnv = (process.env.YOCO_ENV || '').toLowerCase() === 'live';

    const defaultConfig: YocoStoredConfig = {
      environment: isLiveEnv ? 'live' : 'test',
      enabled: true,
      status: 'not_configured',
      testSecretKey: !isLiveEnv ? envSecret : '',
      testPublicKey: !isLiveEnv ? envPublic : '',
      testWebhookSecret: !isLiveEnv ? envWebhook : '',
      liveSecretKey: isLiveEnv ? envSecret : '',
      livePublicKey: isLiveEnv ? envPublic : '',
      liveWebhookSecret: isLiveEnv ? envWebhook : '',
      lastConnectionTest: null,
      lastWebhookReceived: null,
      lastPaymentActivity: null,
      updatedAt: new Date().toISOString(),
    };

    try {
      if (fs.existsSync(CONFIG_FILE_PATH)) {
        const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          ...defaultConfig,
          ...parsed,
          // Overwrite with non-empty env vars if file is empty
          testSecretKey: parsed.testSecretKey || defaultConfig.testSecretKey,
          testPublicKey: parsed.testPublicKey || defaultConfig.testPublicKey,
          testWebhookSecret: parsed.testWebhookSecret || defaultConfig.testWebhookSecret,
          liveSecretKey: parsed.liveSecretKey || defaultConfig.liveSecretKey,
          livePublicKey: parsed.livePublicKey || defaultConfig.livePublicKey,
          liveWebhookSecret: parsed.liveWebhookSecret || defaultConfig.liveWebhookSecret,
        };
      }
    } catch (err) {
      console.warn('Notice reading Yoco config file, using environment defaults:', err);
    }

    return defaultConfig;
  }

  private saveConfig(): void {
    try {
      const dir = path.dirname(CONFIG_FILE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(this.config, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to save Yoco configuration file:', err);
    }
  }

  /**
   * Returns sanitized public configuration with all secrets masked.
   * Never exposes raw secret keys to frontend JavaScript.
   */
  public getPublicConfig(origin: string = ''): YocoPublicConfig {
    const isConfigured =
      this.config.environment === 'live'
        ? Boolean(this.config.liveSecretKey && this.config.liveSecretKey.trim())
        : Boolean(this.config.testSecretKey && this.config.testSecretKey.trim());

    let resolvedStatus: YocoGatewayStatus = this.config.status;
    if (!this.config.enabled) {
      resolvedStatus = 'disconnected';
    } else if (!isConfigured) {
      resolvedStatus = 'not_configured';
    } else if (this.config.lastConnectionTest?.success) {
      resolvedStatus = 'connected';
    }

    const hostOrigin = origin.replace(/\/$/, '');
    const webhookUrl = `${hostOrigin}/api/payments/webhook/yoco`;

    return {
      environment: this.config.environment,
      enabled: this.config.enabled,
      status: resolvedStatus,
      testSecretKeyMasked: this.maskSecret(this.config.testSecretKey),
      testPublicKeyMasked: this.maskSecret(this.config.testPublicKey),
      testWebhookSecretMasked: this.maskSecret(this.config.testWebhookSecret),
      liveSecretKeyMasked: this.maskSecret(this.config.liveSecretKey),
      livePublicKeyMasked: this.maskSecret(this.config.livePublicKey),
      liveWebhookSecretMasked: this.maskSecret(this.config.liveWebhookSecret),
      hasTestSecretKey: Boolean(this.config.testSecretKey?.trim()),
      hasTestPublicKey: Boolean(this.config.testPublicKey?.trim()),
      hasTestWebhookSecret: Boolean(this.config.testWebhookSecret?.trim()),
      hasLiveSecretKey: Boolean(this.config.liveSecretKey?.trim()),
      hasLivePublicKey: Boolean(this.config.livePublicKey?.trim()),
      hasLiveWebhookSecret: Boolean(this.config.liveWebhookSecret?.trim()),
      lastConnectionTest: this.config.lastConnectionTest,
      lastWebhookReceived: this.config.lastWebhookReceived,
      lastPaymentActivity: this.config.lastPaymentActivity,
      webhookUrl,
      updatedAt: this.config.updatedAt,
    };
  }

  /**
   * Internal server-side access to active credentials for the currently selected environment.
   */
  public getActiveCredentials(): {
    environment: YocoEnvironment;
    enabled: boolean;
    secretKey: string;
    publicKey: string;
    webhookSecret: string;
  } {
    const isLive = this.config.environment === 'live';
    const secretKey = (isLive ? this.config.liveSecretKey : this.config.testSecretKey) || '';
    const publicKey = (isLive ? this.config.livePublicKey : this.config.testPublicKey) || '';
    const webhookSecret = (isLive ? this.config.liveWebhookSecret : this.config.testWebhookSecret) || '';

    return {
      environment: this.config.environment,
      enabled: this.config.enabled,
      secretKey: secretKey.trim(),
      publicKey: publicKey.trim(),
      webhookSecret: webhookSecret.trim(),
    };
  }

  /**
   * Update configuration safely. If secrets are not provided (or match mask), preserve existing secrets.
   */
  public updateSettings(params: {
    environment?: YocoEnvironment;
    enabled?: boolean;
    testSecretKey?: string;
    testPublicKey?: string;
    testWebhookSecret?: string;
    liveSecretKey?: string;
    livePublicKey?: string;
    liveWebhookSecret?: string;
  }): { success: boolean; config: YocoPublicConfig } {
    if (params.environment && (params.environment === 'test' || params.environment === 'live')) {
      this.config.environment = params.environment;
    }

    if (typeof params.enabled === 'boolean') {
      this.config.enabled = params.enabled;
    }

    // Only update secrets if an actual new value was provided (not masked)
    const updateSecretIfNew = (newVal: string | undefined, currentKey: keyof YocoStoredConfig) => {
      if (newVal !== undefined && newVal.trim().length > 0 && !newVal.includes('••••')) {
        (this.config as any)[currentKey] = newVal.trim();
      }
    };

    updateSecretIfNew(params.testSecretKey, 'testSecretKey');
    updateSecretIfNew(params.testPublicKey, 'testPublicKey');
    updateSecretIfNew(params.testWebhookSecret, 'testWebhookSecret');
    updateSecretIfNew(params.liveSecretKey, 'liveSecretKey');
    updateSecretIfNew(params.livePublicKey, 'livePublicKey');
    updateSecretIfNew(params.liveWebhookSecret, 'liveWebhookSecret');

    this.config.updatedAt = new Date().toISOString();
    this.saveConfig();

    return {
      success: true,
      config: this.getPublicConfig(),
    };
  }

  /**
   * Perform an authentic connection test against the official Yoco API endpoint.
   * Calls https://payments.yoco.com/api/checkouts with Bearer token.
   */
  public async testConnection(): Promise<YocoConnectionTestResult> {
    const creds = this.getActiveCredentials();
    const env = creds.environment;

    if (!creds.secretKey) {
      const result: YocoConnectionTestResult = {
        timestamp: new Date().toISOString(),
        success: false,
        environment: env,
        message: `No Yoco Secret Key configured for ${env.toUpperCase()} mode. Please enter your ${
          env === 'test' ? 'sk_test_...' : 'sk_live_...'
        } key and save.`,
      };
      this.config.lastConnectionTest = result;
      this.config.status = 'not_configured';
      this.saveConfig();
      return result;
    }

    // Basic format validation
    const expectedPrefix = env === 'test' ? 'sk_test_' : 'sk_live_';
    if (!creds.secretKey.startsWith(expectedPrefix)) {
      const result: YocoConnectionTestResult = {
        timestamp: new Date().toISOString(),
        success: false,
        environment: env,
        message: `Secret key does not begin with expected prefix '${expectedPrefix}' for ${env.toUpperCase()} mode. Please check your credentials.`,
      };
      this.config.lastConnectionTest = result;
      this.config.status = 'error';
      this.saveConfig();
      return result;
    }

    try {
      // Connect to Yoco's Checkouts API with empty payload to test authentication
      const response = await fetch('https://payments.yoco.com/api/checkouts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      const httpStatus = response.status;

      // 401 Unauthorized -> Invalid credentials
      if (httpStatus === 401 || httpStatus === 403) {
        const result: YocoConnectionTestResult = {
          timestamp: new Date().toISOString(),
          success: false,
          environment: env,
          httpStatus,
          message: `Authentication failed (HTTP ${httpStatus}). The supplied secret key was rejected by Yoco for ${env.toUpperCase()} mode.`,
        };
        this.config.lastConnectionTest = result;
        this.config.status = 'error';
        this.saveConfig();
        return result;
      }

      // 400 Bad Request or 200 OK -> Authenticated successfully with Yoco API!
      // (Empty body produces validation error 400 from Yoco which proves credentials passed HTTP Basic/Bearer auth)
      if (httpStatus === 400 || httpStatus === 200 || httpStatus === 201) {
        const result: YocoConnectionTestResult = {
          timestamp: new Date().toISOString(),
          success: true,
          environment: env,
          httpStatus,
          message: `Successfully connected to Yoco API in ${env.toUpperCase()} mode. Authentication verified.`,
        };
        this.config.lastConnectionTest = result;
        this.config.status = 'connected';
        this.saveConfig();
        return result;
      }

      // Other response code
      const result: YocoConnectionTestResult = {
        timestamp: new Date().toISOString(),
        success: false,
        environment: env,
        httpStatus,
        message: `Yoco API returned HTTP status ${httpStatus}. Unable to confirm active connection.`,
      };
      this.config.lastConnectionTest = result;
      this.config.status = 'error';
      this.saveConfig();
      return result;
    } catch (err: any) {
      const result: YocoConnectionTestResult = {
        timestamp: new Date().toISOString(),
        success: false,
        environment: env,
        message: `Network error connecting to Yoco API (https://payments.yoco.com): ${err.message || 'Connection refused'}`,
      };
      this.config.lastConnectionTest = result;
      this.config.status = 'error';
      this.saveConfig();
      return result;
    }
  }

  /**
   * Disconnect Yoco gateway (disables online checkouts without deleting historical data)
   */
  public disconnect(): { success: boolean; config: YocoPublicConfig } {
    this.config.enabled = false;
    this.config.status = 'disconnected';
    this.config.updatedAt = new Date().toISOString();
    this.saveConfig();

    return {
      success: true,
      config: this.getPublicConfig(),
    };
  }

  /**
   * Log webhook activity
   */
  public recordWebhookActivity(eventType: string, status: string): void {
    this.config.lastWebhookReceived = {
      timestamp: new Date().toISOString(),
      eventType,
      status,
    };
    this.saveConfig();
  }

  /**
   * Log verified payment activity
   */
  public recordPaymentActivity(amountCents: number, invoiceNumber: string): void {
    this.config.lastPaymentActivity = {
      timestamp: new Date().toISOString(),
      amountCents,
      invoiceNumber,
      status: 'Completed',
    };
    this.saveConfig();
  }
}

export const yocoConfigService = new YocoConfigService();
