import assert from 'node:assert/strict';
import {
  DEFAULT_AVIO_SITE_THEME,
  createAvioThemeCssVariables,
  validateAvioSiteTheme,
} from '../src/portal/website-builder/engine/theme';

assert.equal(validateAvioSiteTheme(DEFAULT_AVIO_SITE_THEME).valid, true);
const defaultVariables = createAvioThemeCssVariables(DEFAULT_AVIO_SITE_THEME);
assert.equal(defaultVariables['--avio-background-brand-gradient'], DEFAULT_AVIO_SITE_THEME.backgrounds?.brandGradient);
assert.equal(defaultVariables['--avio-background-dark-glass-surface'], DEFAULT_AVIO_SITE_THEME.backgrounds?.darkGlassSurface);
assert.equal(defaultVariables['--avio-effect-glass-blur'], DEFAULT_AVIO_SITE_THEME.effects?.glassBlur);

const customTheme = {
  ...DEFAULT_AVIO_SITE_THEME,
  colors: {
    ...DEFAULT_AVIO_SITE_THEME.colors,
    'accent-hover': '#123456',
  },
  typography: {
    ...DEFAULT_AVIO_SITE_THEME.typography,
    display: 'Manrope, sans-serif',
    displayFont: 'Space Grotesk, sans-serif',
  },
  spacing: {
    ...DEFAULT_AVIO_SITE_THEME.spacing,
    compact: '12px',
    sectionTight: '20px',
  },
  radii: {
    ...(DEFAULT_AVIO_SITE_THEME.radii ?? {}),
    'card-soft': '18px',
  },
  shadows: {
    ...(DEFAULT_AVIO_SITE_THEME.shadows ?? {}),
    'card-lift': '0 8px 24px rgba(0,0,0,.12)',
  },
  backgrounds: {
    ...(DEFAULT_AVIO_SITE_THEME.backgrounds ?? {}),
    'hero-gradient': 'linear-gradient(135deg, #172438, #2563eb)',
  },
  effects: {
    ...(DEFAULT_AVIO_SITE_THEME.effects ?? {}),
    'soft-blur': 'blur(16px)',
  },
  contentWidths: {
    ...(DEFAULT_AVIO_SITE_THEME.contentWidths ?? {}),
    'article-width': '840px',
  },
};
assert.equal(validateAvioSiteTheme(customTheme).valid, true);
const customVariables = createAvioThemeCssVariables(customTheme);
assert.equal(customVariables['--avio-color-accent-hover'], '#123456');
assert.equal(customVariables['--avio-font-display'], 'Manrope, sans-serif');
assert.equal(customVariables['--avio-font-display-font'], 'Space Grotesk, sans-serif');
assert.equal(customVariables['--avio-space-compact'], '12px');
assert.equal(customVariables['--avio-space-section-tight'], '20px');
assert.equal(customVariables['--avio-radius-card-soft'], '18px');
assert.equal(customVariables['--avio-shadow-card-lift'], '0 8px 24px rgba(0,0,0,.12)');
assert.equal(customVariables['--avio-background-hero-gradient'], 'linear-gradient(135deg, #172438, #2563eb)');
assert.equal(customVariables['--avio-effect-soft-blur'], 'blur(16px)');
assert.equal(customVariables['--avio-width-article-width'], '840px');

const unsafeNameTheme = {
  ...DEFAULT_AVIO_SITE_THEME,
  colors: {
    ...DEFAULT_AVIO_SITE_THEME.colors,
    'accent);body{color:red': '#123456',
  },
};
const unsafeNameValidation = validateAvioSiteTheme(unsafeNameTheme);
assert.equal(unsafeNameValidation.valid, false);
assert.ok(unsafeNameValidation.issues.some((issue) => issue.includes('invalid design token name')));

const collidingNamesTheme = {
  ...DEFAULT_AVIO_SITE_THEME,
  colors: {
    ...DEFAULT_AVIO_SITE_THEME.colors,
    accentHover: '#123456',
    'accent-hover': '#654321',
  },
};
const collisionValidation = validateAvioSiteTheme(collidingNamesTheme);
assert.equal(collisionValidation.valid, false);
assert.ok(collisionValidation.issues.some((issue) => issue.includes('duplicate CSS design token names')));

const unsafeValueTheme = {
  ...DEFAULT_AVIO_SITE_THEME,
  colors: {
    ...DEFAULT_AVIO_SITE_THEME.colors,
    accentHover: 'url(javascript:alert(1))',
  },
};
assert.equal(validateAvioSiteTheme(unsafeValueTheme).valid, false);

console.log('Website Studio theme token tests passed.');
