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
};
assert.equal(validateAvioSiteTheme(customTheme).valid, true);
assert.equal(createAvioThemeCssVariables(customTheme)['--avio-color-accent-hover'], '#123456');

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

const unsafeValueTheme = {
  ...DEFAULT_AVIO_SITE_THEME,
  colors: {
    ...DEFAULT_AVIO_SITE_THEME.colors,
    accentHover: 'url(javascript:alert(1))',
  },
};
assert.equal(validateAvioSiteTheme(unsafeValueTheme).valid, false);

console.log('Website Studio theme token tests passed.');
