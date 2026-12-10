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
  clickId?: string;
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

/** Retrieves the server-issued click ID associated with the active referral. */
export function getStoredReferralClickId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: StoredReferral = JSON.parse(raw);
    if (!parsed.expiresAt || Date.now() >= parsed.expiresAt || !parsed.clickId) return null;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed.clickId)
      ? parsed.clickId
      : null;
  } catch {
    return null;
  }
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
    const currentActiveCode = getStoredReferralCode();
    const currentClickId = getStoredReferralClickId();

    // Preserve the first valid server-recorded click for the current attribution window.
    if (currentActiveCode && currentClickId) return currentActiveCode;

    // Retry a failed first-click write on later pages even when the referral query
    // parameter is no longer present. Never replace an already stored first touch.
    const cleanCode = rawCode && rawCode.trim()
      ? rawCode.toUpperCase().trim()
      : currentActiveCode;
    if (!cleanCode || !/^[A-Z0-9_-]{3,32}$/.test(cleanCode)) return currentActiveCode;

    const codeToTrack = currentActiveCode || cleanCode;
    const now = Date.now();
    let previousStored: StoredReferral | null = null;
    try {
      const previousRaw = localStorage.getItem(STORAGE_KEY);
      if (previousRaw) previousStored = JSON.parse(previousRaw) as StoredReferral;
    } catch {
      previousStored = null;
    }
    const storedData: StoredReferral = {
      code: codeToTrack,
      expiresAt: previousStored?.expiresAt && previousStored.expiresAt > now
        ? previousStored.expiresAt
        : now + ATTRIBUTION_WINDOW_MS,
      trackedAt: previousStored?.trackedAt || now,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(storedData));
    setCookie(COOKIE_NAME, codeToTrack, 30);

    try {
      const response = await fetch('/api/affiliates/track-click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referralCode: codeToTrack,
          landingPage: window.location.pathname + window.location.search,
          sessionRef: getSessionRef(),
        }),
      });
      if (response.ok) {
        const result = await response.json();
        if (result?.success && typeof result.clickId === 'string' &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(result.clickId)) {
          storedData.clickId = result.clickId;
          const serverExpiry = Date.parse(String(result.expiresAt || ''));
          if (Number.isFinite(serverExpiry) && serverExpiry > Date.now()) {
            storedData.expiresAt = serverExpiry;
            const cookieDays = Math.max(1, Math.ceil((serverExpiry - Date.now()) / (24 * 60 * 60 * 1000)));
            setCookie(COOKIE_NAME, codeToTrack, cookieDays);
          }
          localStorage.setItem(STORAGE_KEY, JSON.stringify(storedData));
        }
      }
    } catch (trackErr) {
      console.warn('Notice tracking affiliate click:', trackErr);
    }

    return codeToTrack;
  } catch (err) {
    console.warn('Error capturing affiliate code:', err);
    return null;
  }
}
