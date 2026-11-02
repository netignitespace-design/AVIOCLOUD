/**
 * AVIO CLOUD — Affiliate Referral Tracking Engine (Client-Side)
 * 
 * Captures referral parameters (?ref=AVIO-XXXXXX), records first-touch
 * attribution clicks via the backend API, and manages a 30-day attribution
 * window stored securely in localStorage and first-party cookies.
 */

const STORAGE_KEY = 'avio_affiliate_ref';
const COOKIE_NAME = 'avio_ref';
const ATTRIBUTION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface StoredReferral {
  code: string;
  expiresAt: number;
  trackedAt: number;
}

/**
 * Gets a cookie by name
 */
function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'));
  return match ? decodeURIComponent(match[3]) : null;
}

/**
 * Sets a first-party cookie with 30-day max-age
 */
function setCookie(name: string, value: string, days = 30): void {
  if (typeof document === 'undefined') return;
  const maxAge = days * 24 * 60 * 60;
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax`;
}

/**
 * Deletes a cookie
 */
function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax`;
}

/**
 * Generates or retrieves a persistent anonymous session ID for click tracking
 */
function getSessionRef(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    let sessionRef = sessionStorage.getItem('avio_session_ref');
    if (!sessionRef) {
      sessionRef = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      sessionStorage.setItem('avio_session_ref', sessionRef);
    }
    return sessionRef;
  } catch {
    return `sess_${Date.now()}`;
  }
}

/**
 * Retrieves the currently active and non-expired referral code
 */
export function getStoredReferralCode(): string | null {
  if (typeof window === 'undefined') return null;

  try {
    // 1. Check localStorage
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: StoredReferral = JSON.parse(raw);
      if (parsed.expiresAt && Date.now() < parsed.expiresAt && parsed.code) {
        return parsed.code.toUpperCase().trim();
      } else {
        // Expired
        clearReferralCode();
      }
    }

    // 2. Fallback to cookie
    const cookieVal = getCookie(COOKIE_NAME);
    if (cookieVal && cookieVal.trim()) {
      return cookieVal.toUpperCase().trim();
    }
  } catch {
    // Ignore JSON parse errors or access exceptions
  }

  return null;
}

/**
 * Explicitly clears any active referral attribution
 */
export function clearReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    deleteCookie(COOKIE_NAME);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Captures referral parameters from URL query string (?ref=... or ?aff=...),
 * fires the attribution click tracking endpoint, and stores the attribution.
 */
export async function captureReferralCode(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const rawCode = urlParams.get('ref') || urlParams.get('aff') || urlParams.get('referral');

    if (!rawCode || !rawCode.trim()) {
      return getStoredReferralCode();
    }

    const cleanCode = rawCode.toUpperCase().trim();

    // Basic format validation: alphanumeric with optional hyphens/underscores
    if (!/^[A-Z0-9\-_]{3,32}$/.test(cleanCode)) {
      return getStoredReferralCode();
    }

    const currentActiveCode = getStoredReferralCode();

    // If already active with the exact same referral code, no need to duplicate tracking immediately
    if (currentActiveCode === cleanCode) {
      return cleanCode;
    }

    const now = Date.now();
    const storedData: StoredReferral = {
      code: cleanCode,
      expiresAt: now + ATTRIBUTION_WINDOW_MS,
      trackedAt: now,
    };

    // Store attribution in localStorage and cookie
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storedData));
    setCookie(COOKIE_NAME, cleanCode, 30);

    // Track click on backend server
    try {
      const sessionRef = getSessionRef();
      const landingPage = window.location.pathname + window.location.search;

      await fetch('/api/affiliates/track-click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referralCode: cleanCode,
          landingPage,
          sessionRef,
        }),
      });
    } catch (trackErr) {
      console.warn('Notice tracking affiliate click:', trackErr);
    }

    return cleanCode;
  } catch (err) {
    console.warn('Error capturing affiliate code:', err);
    return null;
  }
}
