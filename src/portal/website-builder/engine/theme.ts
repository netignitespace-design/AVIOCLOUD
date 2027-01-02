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
    glow: '0 0 36px rgba(59, 130, 246, 0.18)',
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
  },
  contentWidths: {
    narrow: '720px',
    default: '1200px',
    wide: '1440px',
  },
};


export type AvioSiteThemePreset = {
  id: 'balanced' | 'minimal' | 'bold' | 'dark' | 'warm';
  name: string;
  description: string;
  preview: string;
  theme: Partial<AvioSiteTheme>;
};

export const AVIO_SITE_THEME_PRESETS: readonly AvioSiteThemePreset[] = [
  {
    id: 'balanced',
    name: 'Balanced',
    description: 'Clean, versatile and professional.',
    preview: 'linear-gradient(135deg, #172438 0%, #2563eb 58%, #e2e8f0 100%)',
    theme: {
      colors: { primary: '#172438', secondary: '#2563eb', text: '#172438', muted: '#64748b', background: '#ffffff', surface: '#f7f8fa', border: '#e2e8f0', onPrimary: '#ffffff' },
      typography: { heading: 'Inter, ui-sans-serif, system-ui, sans-serif', body: 'Inter, ui-sans-serif, system-ui, sans-serif' },
      backgrounds: { brandGradient: 'linear-gradient(135deg, #172438 0%, #2563eb 58%, #60a5fa 100%)', softGradient: 'linear-gradient(135deg, #f7f8fa 0%, #e8eef7 100%)', warmGradient: 'linear-gradient(135deg, #f5f0e8 0%, #ffffff 100%)', glassSurface: 'rgba(255, 255, 255, 0.72)', darkGlassSurface: 'rgba(15, 23, 42, 0.72)' },
      radii: { card: '14px', button: '8px', pill: '999px' },
    },
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Quiet neutrals, crisp type and restrained details.',
    preview: 'linear-gradient(135deg, #111827 0%, #64748b 48%, #f8fafc 100%)',
    theme: {
      colors: { primary: '#111827', secondary: '#475569', text: '#111827', muted: '#64748b', background: '#ffffff', surface: '#f8fafc', border: '#e2e8f0', onPrimary: '#ffffff' },
      typography: { heading: 'Inter, ui-sans-serif, system-ui, sans-serif', body: 'Inter, ui-sans-serif, system-ui, sans-serif' },
      backgrounds: { brandGradient: 'linear-gradient(135deg, #111827 0%, #475569 100%)', softGradient: 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%)', warmGradient: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)', glassSurface: 'rgba(255, 255, 255, 0.82)', darkGlassSurface: 'rgba(17, 24, 39, 0.78)' },
      radii: { card: '8px', button: '6px', pill: '999px' },
    },
  },
  {
    id: 'bold',
    name: 'Bold',
    description: 'High contrast, confident colour and stronger accents.',
    preview: 'linear-gradient(135deg, #111827 0%, #7c3aed 52%, #f97316 100%)',
    theme: {
      colors: { primary: '#111827', secondary: '#7c3aed', text: '#111827', muted: '#64748b', background: '#ffffff', surface: '#f8fafc', border: '#ddd6fe', onPrimary: '#ffffff' },
      typography: { heading: 'Space Grotesk, ui-sans-serif, system-ui, sans-serif', body: 'Inter, ui-sans-serif, system-ui, sans-serif' },
      backgrounds: { brandGradient: 'linear-gradient(135deg, #111827 0%, #7c3aed 52%, #f97316 100%)', softGradient: 'linear-gradient(135deg, #f5f3ff 0%, #fff7ed 100%)', warmGradient: 'linear-gradient(135deg, #fff7ed 0%, #ffffff 100%)', glassSurface: 'rgba(255, 255, 255, 0.76)', darkGlassSurface: 'rgba(17, 24, 39, 0.8)' },
      radii: { card: '18px', button: '10px', pill: '999px' },
      shadows: { card: '0 12px 32px rgba(124, 58, 237, 0.12)', elevated: '0 22px 54px rgba(17, 24, 39, 0.2)', glow: '0 0 40px rgba(124, 58, 237, 0.24)' },
    },
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Deep surfaces, cool accents and luminous contrast.',
    preview: 'linear-gradient(135deg, #020617 0%, #1d4ed8 58%, #38bdf8 100%)',
    theme: {
      colors: { primary: '#0f172a', secondary: '#3b82f6', text: '#f8fafc', muted: '#94a3b8', background: '#020617', surface: '#0f172a', border: '#334155', onPrimary: '#ffffff' },
      typography: { heading: 'Manrope, ui-sans-serif, system-ui, sans-serif', body: 'Inter, ui-sans-serif, system-ui, sans-serif' },
      backgrounds: { brandGradient: 'linear-gradient(135deg, #020617 0%, #1d4ed8 58%, #38bdf8 100%)', softGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', warmGradient: 'linear-gradient(135deg, #1f2937 0%, #0f172a 100%)', glassSurface: 'rgba(255, 255, 255, 0.12)', darkGlassSurface: 'rgba(2, 6, 23, 0.76)' },
      radii: { card: '14px', button: '8px', pill: '999px' },
      shadows: { card: '0 12px 32px rgba(0, 0, 0, 0.3)', elevated: '0 22px 54px rgba(0, 0, 0, 0.42)', glow: '0 0 42px rgba(56, 189, 248, 0.2)' },
    },
  },
  {
    id: 'warm',
    name: 'Warm neutral',
    description: 'Soft earth tones, editorial typography and gentle contrast.',
    preview: 'linear-gradient(135deg, #292524 0%, #a16207 50%, #f5f0e8 100%)',
    theme: {
      colors: { primary: '#292524', secondary: '#a16207', text: '#292524', muted: '#78716c', background: '#fffdf9', surface: '#f5f0e8', border: '#e7dfd3', onPrimary: '#ffffff' },
      typography: { heading: 'Playfair Display, Georgia, serif', body: 'Inter, ui-sans-serif, system-ui, sans-serif' },
      backgrounds: { brandGradient: 'linear-gradient(135deg, #292524 0%, #a16207 50%, #d6a66a 100%)', softGradient: 'linear-gradient(135deg, #f5f0e8 0%, #fffdf9 100%)', warmGradient: 'linear-gradient(135deg, #eadfce 0%, #fffdf9 100%)', glassSurface: 'rgba(255, 253, 249, 0.78)', darkGlassSurface: 'rgba(41, 37, 36, 0.78)' },
      radii: { card: '12px', button: '7px', pill: '999px' },
    },
  },
];

export function applyAvioSiteThemePreset(
  currentTheme: Partial<AvioSiteTheme> | null | undefined,
  presetId: AvioSiteThemePreset['id'],
): AvioSiteTheme {
  const preset = AVIO_SITE_THEME_PRESETS.find((item) => item.id === presetId);
  if (!preset) throw new Error('Unknown AVIO site theme preset: ' + presetId);
  const current = mergeAvioSiteTheme(currentTheme);
  const next: AvioSiteTheme = {
    ...current,
    colors: { ...current.colors, ...(preset.theme.colors ?? {}) },
    typography: { ...current.typography, ...(preset.theme.typography ?? {}) },
    spacing: { ...current.spacing, ...(preset.theme.spacing ?? {}) },
    radii: { ...current.radii, ...(preset.theme.radii ?? {}) },
    shadows: { ...current.shadows, ...(preset.theme.shadows ?? {}) },
    backgrounds: { ...current.backgrounds, ...(preset.theme.backgrounds ?? {}) },
    effects: { ...current.effects, ...(preset.theme.effects ?? {}) },
    contentWidths: { ...current.contentWidths, ...(preset.theme.contentWidths ?? {}) },
  };
  const validation = validateAvioSiteTheme(next);
  if (!validation.valid) throw new Error('Invalid AVIO theme preset: ' + validation.issues.join(' '));
  return next;
}

const DANGEROUS_CSS = /[;{}<>\u0000-\u001f\u007f]|url\s*\(|expression\s*\(|javascript\s*:|@import|<\/style/i;

export function isSafeAvioThemeTokenKey(key: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(key);
}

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
    const normalizedNames = new Set<string>();
    const entries = Object.entries(group as Record<string, unknown>);
    if (entries.length > 64) issues.push(groupName + ' may contain at most 64 design tokens.');
    for (const [key, token] of Object.entries(group as Record<string, unknown>)) {
      if (key.length > 40 || !/^[a-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*$/.test(key)) {
        issues.push(groupName + ' contains an invalid design token name: ' + key + '.');
      }
      const normalizedName = key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()).toLowerCase();
      if (normalizedNames.has(normalizedName)) {
        issues.push(groupName + ' contains duplicate CSS design token names: ' + normalizedName + '.');
      }
      normalizedNames.add(normalizedName);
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
  for (const [key, value] of Object.entries(resolved.typography)) variables['--avio-font-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = cssValue(value);
  for (const [key, value] of Object.entries(resolved.spacing)) variables['--avio-space-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = cssValue(value);
  for (const [key, value] of Object.entries(resolved.radii ?? {})) variables['--avio-radius-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = cssValue(value);
  for (const [key, value] of Object.entries(resolved.shadows ?? {})) variables['--avio-shadow-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = value;
  for (const [key, value] of Object.entries(resolved.backgrounds ?? {})) variables['--avio-background-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = value;
  for (const [key, value] of Object.entries(resolved.effects ?? {})) variables['--avio-effect-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = value;
  for (const [key, value] of Object.entries(resolved.contentWidths ?? {})) variables['--avio-width-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())] = cssValue(value);
  return variables;
}
