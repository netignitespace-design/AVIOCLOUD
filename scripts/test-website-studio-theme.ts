import assert from 'node:assert/strict';
import {
  DEFAULT_AVIO_SITE_THEME,
  createAvioThemeCssVariables,
  validateAvioSiteTheme,
} from '../src/portal/website-builder/engine/theme';

assert.equal(validateAvioSiteTheme(DEFAULT_AVIO_SITE_THEME).valid, true);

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
};
assert.equal(validateAvioSiteTheme(customTheme).valid, true);
const customVariables = createAvioThemeCssVariables(customTheme);
assert.equal(customVariables['--avio-color-accent-hover'], '#123456');
assert.equal(customVariables['--avio-font-display'], 'Manrope, sans-serif');
assert.equal(customVariables['--avio-font-display-font'], 'Space Grotesk, sans-serif');
assert.equal(customVariables['--avio-space-compact'], '12px');
assert.equal(customVariables['--avio-space-section-tight'], '20px');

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
