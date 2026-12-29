import type { AvioSiteTheme } from './types';

export const DEFAULT_AVIO_SITE_THEME: AvioSiteTheme = {
  colors: {
    primary: '#172438',
    secondary: '#e65a25',
    text: '#172438',
    muted: '#64748b',
    background: '#ffffff',
    surface: '#f7f8fa',
    border: '#e2e8f0',
    onPrimary: '#ffffff',
  },
  typography: {
    heading: 'Inter, ui-sans-serif, system-ui, sans-serif',
    body: 'Inter, ui-sans-serif, system-ui, sans-serif',
  },
  spacing: {
    section: '72px',
    content: '24px',
    container: '1200px',
  },
  radii: {
    card: '14px',
    button: '8px',
    pill: '999px',
  },
  shadows: {
    card: '0 8px 28px rgba(23, 36, 56, 0.08)',
    elevated: '0 18px 48px rgba(15, 23, 42, 0.16)',
  },
  backgrounds: {
    brandGradient: 'linear-gradient(135deg, #172438 0%, #2563eb 58%, #60a5fa 100%)',
    softGradient: 'linear-gradient(135deg, #f7f8fa 0%, #e8eef7 100%)',
    warmGradient: 'linear-gradient(135deg, #f5f0e8 0%, #ffffff 100%)',
    glassSurface: 'rgba(255, 255, 255, 0.72)',
    darkGlassSurface: 'rgba(15, 23, 42, 0.72)',
  },
  effects: {
    glassBlur: 'blur(18px)',
    softGlow: '0 0 36px rgba(59, 130, 246, 0.18)',
  },
  contentWidths: {
    narrow: '720px',
    default: '1200px',
    wide: '1440px',
  },
};

const DANGEROUS_CSS = /[;{}<>\u0000-\u001f\u007f]|url\s*\(|expression\s*\(|javascript\s*:|@import|<\/style/i;

function safeToken(value: string | number): boolean {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 && value <= 100000;
  return value.length <= 256 && !value.includes('\\') && !DANGEROUS_CSS.test(value);
}

export function mergeAvioSiteTheme(theme?: Partial<AvioSiteTheme> | null): AvioSiteTheme {
  if (!theme) return structuredClone(DEFAULT_AVIO_SITE_THEME);
  return {
    colors: { ...DEFAULT_AVIO_SITE_THEME.colors, ...(theme.colors ?? {}) },
    typography: { ...DEFAULT_AVIO_SITE_THEME.typography, ...(theme.typography ?? {}) },
    spacing: { ...DEFAULT_AVIO_SITE_THEME.spacing, ...(theme.spacing ?? {}) },
    radii: { ...DEFAULT_AVIO_SITE_THEME.radii, ...(theme.radii ?? {}) },
    shadows: { ...DEFAULT_AVIO_SITE_THEME.shadows, ...(theme.shadows ?? {}) },
    backgrounds: { ...DEFAULT_AVIO_SITE_THEME.backgrounds, ...(theme.backgrounds ?? {}) },
    effects: { ...DEFAULT_AVIO_SITE_THEME.effects, ...(theme.effects ?? {}) },
    contentWidths: { ...DEFAULT_AVIO_SITE_THEME.contentWidths, ...(theme.contentWidths ?? {}) },
  };
}

export function validateAvioSiteTheme(value: unknown): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { valid: false, issues: ['A site theme must be an object.'] };
  }
  const theme = value as Record<string, unknown>;
  for (const groupName of ['colors', 'typography', 'spacing', 'radii', 'shadows', 'backgrounds', 'effects', 'contentWidths']) {
    const group = theme[groupName];
    if (group === undefined) continue;
    if (!group || typeof group !== 'object' || Array.isArray(group)) {
      issues.push(groupName + ' must be an object.');
      continue;
    }
    for (const [key, token] of Object.entries(group as Record<string, unknown>)) {
      if (!(typeof token === 'string' || typeof token === 'number') || !safeToken(token)) {
        issues.push(groupName + '.' + key + ' contains an invalid design token.');
      }
    }
  }
  return { valid: issues.length === 0, issues };
}

function cssValue(value: string | number): string {
  return typeof value === 'number' ? value + 'px' : value;
}

export function createAvioThemeCssVariables(theme?: Partial<AvioSiteTheme> | null): Record<string, string> {
  const resolved = mergeAvioSiteTheme(theme);
  const validation = validateAvioSiteTheme(resolved);
  if (!validation.valid) throw new Error('Invalid AVIO site theme: ' + validation.issues.join(' '));
  const variables: Record<string, string> = {};
  for (const [key, value] of Object.entries(resolved.colors)) variables['--avio-color-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = cssValue(value);
  for (const [key, value] of Object.entries(resolved.typography)) variables['--avio-font-' + key] = cssValue(value);
  for (const [key, value] of Object.entries(resolved.spacing)) variables['--avio-space-' + key] = cssValue(value);
  for (const [key, value] of Object.entries(resolved.radii ?? {})) variables['--avio-radius-' + key] = cssValue(value);
  for (const [key, value] of Object.entries(resolved.shadows ?? {})) variables['--avio-shadow-' + key] = value;
  for (const [key, value] of Object.entries(resolved.backgrounds ?? {})) variables['--avio-background-' + key] = value;
  for (const [key, value] of Object.entries(resolved.effects ?? {})) variables['--avio-effect-' + key] = value;
  for (const [key, value] of Object.entries(resolved.contentWidths ?? {})) variables['--avio-width-' + key] = cssValue(value);
  return variables;
}
