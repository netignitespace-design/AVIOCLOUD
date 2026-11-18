import { Request, Response, NextFunction, RequestHandler } from 'express';
import { createHash } from 'node:crypto';
import { getSupabaseAdmin } from './supabase.js';

export interface RateLimitInfo {
  totalHits: number;
  resetTime: number; // Unix timestamp in milliseconds
}

export interface RateLimitStore {
  increment(key: string, windowMs: number): Promise<RateLimitInfo>;
  decrement(key: string): Promise<void>;
  resetKey(key: string): Promise<void>;
  destroy?(): void;
}

/**
 * In-memory rate limit store with active TTL cleanup
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private hits: Map<string, { count: number; resetTime: number }> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(cleanupIntervalMs = 60_000) {
    // Periodic garbage collection for expired entries to prevent memory leaks
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [key, record] of this.hits.entries()) {
        if (now >= record.resetTime) {
          this.hits.delete(key);
        }
      }
    }, cleanupIntervalMs);

    // Allow process to exit cleanly without waiting on interval
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  async increment(key: string, windowMs: number): Promise<RateLimitInfo> {
    const now = Date.now();
    const existing = this.hits.get(key);

    if (!existing || now >= existing.resetTime) {
      const resetTime = now + windowMs;
      this.hits.set(key, { count: 1, resetTime });
      return { totalHits: 1, resetTime };
    }

    existing.count += 1;
    return { totalHits: existing.count, resetTime: existing.resetTime };
  }

  async decrement(key: string): Promise<void> {
    const existing = this.hits.get(key);
    if (existing && existing.count > 0) {
      existing.count -= 1;
    }
  }

  async resetKey(key: string): Promise<void> {
    this.hits.delete(key);
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.hits.clear();
  }
}

/**
 * Helper to safely extract client IP considering trusted proxy configuration
 */
export function getClientIp(req: Request): string {
  // If trust proxy is configured in Express, req.ip will reflect the verified client IP
  if (req.ip) {
    return req.ip.replace(/^::ffff:/, '');
  }

  // Fallback to socket remote address
  const socketAddress = req.socket?.remoteAddress;
  if (socketAddress) {
    return socketAddress.replace(/^::ffff:/, '');
  }

  return '127.0.0.1';
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message?: string;
  name?: string;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
  store?: RateLimitStore;
}

/**
 * Shared Postgres rate-limit store for production serverless instances.
 * Raw IP/email-derived keys are SHA-256 hashed before storage.
 */
export class SupabaseRateLimitStore implements RateLimitStore {
  async increment(key: string, windowMs: number): Promise<RateLimitInfo> {
    const supabase = getSupabaseAdmin();
    if (!supabase) throw new Error('Shared rate-limit database is not configured.');

    const keyHash = createHash('sha256').update(key, 'utf8').digest('hex');
    const { data, error } = await supabase.rpc('increment_api_rate_limit', {
      p_key_hash: keyHash,
      p_window_ms: Math.floor(windowMs),
    });
    if (error) throw error;

    const row = Array.isArray(data) ? data[0] : data;
    const totalHits = Number(row?.total_hits);
    const resetTime = Date.parse(String(row?.reset_time || ''));
    if (!Number.isSafeInteger(totalHits) || totalHits < 1 || !Number.isFinite(resetTime)) {
      throw new Error('Shared rate-limit database returned an invalid response.');
    }
    return { totalHits, resetTime };
  }

  async decrement(_key: string): Promise<void> {
    // No current route decrements a hit. Do not weaken the atomic counter with a read-modify-write.
  }

  async resetKey(_key: string): Promise<void> {
    // Reset is intentionally unsupported so callers cannot clear another request budget.
  }
}

const defaultMemoryStore = new MemoryRateLimitStore();
const isStrictProduction = process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV !== 'preview';
const defaultRateLimitStore: RateLimitStore = isStrictProduction
  ? new SupabaseRateLimitStore()
  : defaultMemoryStore;

/**
 * Creates a rate limiting middleware with standard RFC rate limit headers
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const {
    windowMs,
    max,
    message = 'Too many requests. Please try again later.',
    name = 'rate-limiter',
    keyGenerator = (req: Request) => `${name}:${getClientIp(req)}`,
    skip = () => false,
    store = defaultRateLimitStore,
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    if (skip(req)) {
      return next();
    }

    try {
      const key = keyGenerator(req);
      const { totalHits, resetTime } = await store.increment(key, windowMs);
      const now = Date.now();
      const retryAfterSeconds = Math.max(1, Math.ceil((resetTime - now) / 1000));
      const remaining = Math.max(0, max - totalHits);

      // Standard RateLimit and Retry-After headers
      res.setHeader('RateLimit-Limit', max);
      res.setHeader('RateLimit-Remaining', remaining);
      res.setHeader('RateLimit-Reset', Math.ceil(resetTime / 1000));

      if (totalHits > max) {
        res.setHeader('Retry-After', retryAfterSeconds);
        return res.status(429).json({
          success: false,
          error: message,
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfterSeconds,
        });
      }

      next();
    } catch (err) {
      console.error(`[RateLimiter:${name}] Store error:`, err instanceof Error ? err.message : 'Unknown error');
      if (isStrictProduction) {
        res.setHeader('Retry-After', 30);
        return res.status(503).json({
          success: false,
          error: 'Request protection is temporarily unavailable. Please try again shortly.',
          code: 'RATE_LIMIT_STORE_UNAVAILABLE',
          retryAfterSeconds: 30,
        });
      }
      next();
    }
  };
}

// Environment-aware threshold resolution
const isProduction = process.env.NODE_ENV === 'production';

// Public Enquiry Limiters: 5 requests per 15 minutes per IP in production
const contactMax = Number(process.env.RATE_LIMIT_CONTACT_MAX) || (isProduction ? 5 : 20);
const designMax = Number(process.env.RATE_LIMIT_DESIGN_MAX) || (isProduction ? 5 : 20);
const managementMax = Number(process.env.RATE_LIMIT_MANAGEMENT_MAX) || (isProduction ? 5 : 20);

export const contactLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: contactMax,
  name: 'contact',
  message: 'Too many contact enquiries from this network. Please wait a few minutes before submitting again.',
});

export const designLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: designMax,
  name: 'design',
  message: 'Too many project inquiries from this network. Please wait a few minutes before submitting again.',
});

export const managementLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: managementMax,
  name: 'management',
  message: 'Too many management onboarding requests from this network. Please wait a few minutes before submitting again.',
});

// Public abandoned-checkout resume: limit order-ID probing independently from new enquiries.
export const checkoutResumeLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_CHECKOUT_RESUME_MAX) || (isProduction ? 5 : 20),
  name: 'checkout-resume',
  message: 'Too many order resume attempts. Please wait before trying again.',
});

// Authentication Login Limiter: 5 attempts per 15 minutes (scoped to IP + email combination)
const loginMax = Number(process.env.RATE_LIMIT_LOGIN_MAX) || (isProduction ? 5 : 20);
export const authLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: loginMax,
  name: 'auth-login',
  message: 'Too many sign-in attempts. For security reasons, please wait 15 minutes before trying again.',
  keyGenerator: (req: Request) => {
    const ip = getClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `login:${ip}:${email || 'anon'}`;
  },
});

// Password Recovery Limiter: 3 requests per 60 minutes per IP
const forgotPasswordMax = Number(process.env.RATE_LIMIT_FORGOT_PASSWORD_MAX) || (isProduction ? 3 : 10);
export const passwordResetLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: forgotPasswordMax,
  name: 'auth-reset',
  message: 'Too many password reset requests. Please wait before requesting another recovery email.',
});

// Authenticated Client Portal Limiter: 120 requests per 1 minute
const portalMax = Number(process.env.RATE_LIMIT_PORTAL_MAX) || 120;
export const clientPortalLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: portalMax,
  name: 'portal-client',
  message: 'Portal request rate limit reached. Please pause momentarily.',
  keyGenerator: (req: any) => {
    return `portal:${req.clientUser?.id || getClientIp(req)}`;
  },
});

// Administrator Console Limiter: 300 requests per 1 minute
const adminMax = Number(process.env.RATE_LIMIT_ADMIN_MAX) || 300;
export const adminPortalLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: adminMax,
  name: 'portal-admin',
  message: 'Admin console request rate limit reached.',
  keyGenerator: (req: any) => {
    return `admin:${req.clientUser?.id || getClientIp(req)}`;
  },
});

// Public invitation verification and acceptance: 5 requests per 15 minutes per IP.
export const invitationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_INVITATION_MAX) || (isProduction ? 5 : 20),
  name: 'auth-invitation',
  message: 'Too many invitation attempts. Please wait before trying again.',
});

// Public affiliate click tracking: bounded to discourage artificial click inflation.
export const affiliateTrackingLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_AFFILIATE_TRACK_MAX) || (isProduction ? 60 : 120),
  name: 'affiliate-tracking',
  message: 'Too many referral tracking requests. Please try again shortly.',
});
