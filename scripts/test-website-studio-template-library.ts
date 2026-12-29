import assert from 'node:assert/strict';
import {
  getAvioTemplateLibraryCounts,
  getAvioTemplateLibraryMetadata,
  matchesAvioTemplateLibraryFilters,
  validateAvioTemplateLibrary,
} from '../src/portal/website-builder/engine/templateLibrary.js';

const audit = validateAvioTemplateLibrary();
assert.equal(audit.valid, true, audit.issues.join('\n'));
assert.ok(audit.templateCount >= 20, 'The library should include a useful starter collection.');
assert.ok(audit.pageLayoutCount >= 4, 'Both page and section libraries must be populated.');
assert.ok(audit.websiteStarterCount >= 3, 'Complete website starters must remain available.');

const counts = getAvioTemplateLibraryCounts();
assert.equal(counts.sections > 0, true);
assert.equal(counts.headers > 0, true);
assert.equal(counts.footers > 0, true);

assert.equal(getAvioTemplateLibraryMetadata('section-hero-dark', 'sections').category, 'hero');
assert.equal(getAvioTemplateLibraryMetadata('section-hero-dark', 'sections').style, 'dark');
assert.equal(getAvioTemplateLibraryMetadata('page-contact', 'page').category, 'contact');
assert.equal(getAvioTemplateLibraryMetadata('starter-property', 'website').category, 'property');
assert.equal(matchesAvioTemplateLibraryFilters('section-hero-dark', 'sections', 'hero', 'dark'), true);
assert.equal(matchesAvioTemplateLibraryFilters('section-hero-dark', 'sections', 'pricing', 'dark'), false);

console.log('Website Studio template library validation passed:', counts);
