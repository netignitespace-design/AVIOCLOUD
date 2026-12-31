import assert from 'node:assert/strict';
import {
  getAvioTemplateLibraryCounts,
  getAvioTemplateLibraryMetadata,
  matchesAvioTemplateLibraryFilters,
  readAvioTemplateLibraryPreferences,
  updateAvioTemplateLibraryPreferences,
  validateAvioTemplateLibrary,
} from '../src/portal/website-builder/engine/templateLibrary.js';
import { AVIO_SITE_THEME_PRESETS, applyAvioSiteThemePreset, createAvioThemeCssVariables, validateAvioSiteTheme } from '../src/portal/website-builder/engine/theme.js';
import { AVIO_TEMPLATE_SCHEMA_VERSION, createAvioTemplateDocument, validateAvioTemplateDocument } from '../src/portal/website-builder/engine/templates.js';
import { createEmptyAvioPageDocument, validateAvioPageDocument } from '../src/portal/website-builder/engine/document.js';
import { getAvioBuiltInStylePresets, validateAvioStylePreset } from '../src/portal/website-builder/engine/stylePresets.js';
import { applyAvioCommand } from '../src/portal/website-builder/engine/commands.js';
import { getAvioComponent } from '../src/portal/website-builder/engine/registry.js';
import { AVIO_ICON_LIBRARY } from '../src/portal/website-builder/engine/iconLibrary.js';
import { createAvioSavedSection, createAvioSavedSectionPreviewDocument } from '../src/portal/website-builder/engine/reusableSections.js';
import { cloneAvioSavedComponent, createAvioSavedComponent, createAvioSavedComponentPreviewDocument } from '../src/portal/website-builder/engine/reusableComponents.js';

const audit = validateAvioTemplateLibrary();
assert.equal(audit.valid, true, audit.issues.join('\n'));
assert.ok(audit.templateCount >= 20, 'The library should include a useful starter collection.');
assert.ok(audit.pageLayoutCount >= 4, 'Both page and section libraries must be populated.');
assert.ok(audit.websiteStarterCount >= 3, 'Complete website starters must remain available.');

const templateDocument = createAvioTemplateDocument('section-hero-split', (() => { let id = 0; return () => 'template_contract_node_' + id++; })());
assert.equal(AVIO_TEMPLATE_SCHEMA_VERSION, 1);
assert.equal(templateDocument.schemaVersion, AVIO_TEMPLATE_SCHEMA_VERSION);
assert.equal(validateAvioTemplateDocument(templateDocument).valid, true);

assert.ok(AVIO_ICON_LIBRARY.length >= 40, 'The icon library should offer a useful curated selection.');
const iconDefinition = getAvioComponent('Icon');
assert.ok(iconDefinition, 'Icon must be a registered native component.');
assert.deepEqual(iconDefinition.validateProps({ name: 'mail', size: 28, strokeWidth: 2, color: '#2563eb', ariaLabel: 'Email us' }), []);
assert.ok(iconDefinition.validateProps({ name: 'untrusted-icon', size: 28, strokeWidth: 2, color: '#2563eb', ariaLabel: '' }).length > 0, 'Unknown icon names must be rejected.');
assert.ok(iconDefinition.validateProps({ name: 'mail', size: 999, strokeWidth: 2, color: '#2563eb', ariaLabel: '' }).length > 0, 'Icon size must stay within the supported range.');

const savedSectionPage = createEmptyAvioPageDocument('saved_section_preview_test', () => 'saved_section_preview_root');
const savedSectionSubtree = createAvioTemplateDocument('section-hero-centred', (() => { let id = 0; return () => 'saved_section_node_' + id++; })()).subtree;
Object.assign(savedSectionPage.nodes, savedSectionSubtree.nodes);
savedSectionPage.nodes[savedSectionPage.rootNodeId].slots.content.push(savedSectionSubtree.rootId);
const savedSection = createAvioSavedSection(savedSectionPage, savedSectionSubtree.rootId, 'Preview test section', 'saved_preview_test');
const savedSectionPreview = createAvioSavedSectionPreviewDocument(savedSection);
assert.equal(validateAvioPageDocument(savedSectionPreview).valid, true, 'Saved section preview must be a valid native document.');
assert.deepEqual(savedSectionPreview.nodes[savedSectionPreview.rootNodeId].slots.content, [savedSection.rootId], 'Preview must reference the original saved subtree without mutating it.');

const savedComponent = createAvioSavedComponent(savedSectionPage, savedSectionSubtree.rootId, 'Reusable feature', 'saved_component_test');
assert.equal(savedComponent.rootType, 'Section');
const savedComponentPreview = createAvioSavedComponentPreviewDocument(savedComponent);
assert.equal(validateAvioPageDocument(savedComponentPreview).valid, true, 'Reusable component preview must be a valid native document.');
const clonedComponentNodes = cloneAvioSavedComponent(savedComponent, (() => { let id = 0; return () => 'cloned_component_' + id++; })());
assert.equal(Object.values(clonedComponentNodes)[0].type, savedComponent.rootType, 'Cloned reusable component must preserve its root element type.');
assert.notEqual(Object.values(clonedComponentNodes)[0].id, savedComponent.rootId, 'Cloned reusable components must receive fresh node IDs.');

const columnPage = createEmptyAvioPageDocument('saved_column_component_test', () => 'saved_column_page_root');
const rowDefinition = getAvioComponent('Row')!;
const columnDefinition = getAvioComponent('Column')!;
const savedRowId = 'saved_column_row';
const savedColumnId = 'saved_column_node';
columnPage.nodes[savedRowId] = { id: savedRowId, type: 'Row', componentVersion: rowDefinition.version, props: rowDefinition.defaultProps, styles: {}, slots: { columns: [savedColumnId] } };
columnPage.nodes[savedColumnId] = { id: savedColumnId, type: 'Column', componentVersion: columnDefinition.version, props: columnDefinition.defaultProps, styles: {}, slots: { content: [] } };
columnPage.nodes[columnPage.rootNodeId].slots.content.push(savedRowId);
const savedColumnComponent = createAvioSavedComponent(columnPage, savedColumnId, 'Reusable column', 'saved_column_component');
assert.equal(validateAvioPageDocument(createAvioSavedComponentPreviewDocument(savedColumnComponent)).valid, true, 'A saved column must preview inside a synthetic row wrapper.');

const counts = getAvioTemplateLibraryCounts();
assert.equal(counts.sections > 0, true);
assert.equal(counts.headers > 0, true);
assert.equal(counts.footers > 0, true);

assert.equal(getAvioTemplateLibraryMetadata('section-hero-dark', 'sections').category, 'hero');
assert.equal(getAvioTemplateLibraryMetadata('section-hero-dark', 'sections').style, 'dark');
assert.equal(getAvioTemplateLibraryMetadata('page-contact', 'page').category, 'contact');
assert.equal(getAvioTemplateLibraryMetadata('starter-property', 'website').category, 'property');
assert.equal(getAvioTemplateLibraryMetadata('starter-creative-studio', 'website').category, 'creative');
assert.equal(getAvioTemplateLibraryMetadata('section-portfolio-grid', 'sections').category, 'portfolio');
assert.equal(getAvioTemplateLibraryMetadata('section-products-grid', 'sections').category, 'products');
assert.equal(matchesAvioTemplateLibraryFilters('section-hero-dark', 'sections', 'hero', 'dark'), true);
assert.equal(matchesAvioTemplateLibraryFilters('section-hero-dark', 'sections', 'pricing', 'dark'), false);
assert.equal(matchesAvioTemplateLibraryFilters('section-portfolio-grid', 'sections', 'portfolio', 'balanced'), true);
const preferences = updateAvioTemplateLibraryPreferences({}, { favoriteId: 'page-portfolio', recentId: 'section-blog-grid' });
assert.deepEqual(readAvioTemplateLibraryPreferences(preferences).favoriteIds, ['page-portfolio']);
assert.deepEqual(readAvioTemplateLibraryPreferences(preferences).recentIds, ['section-blog-grid']);
assert.equal(matchesAvioTemplateLibraryFilters('page-portfolio', 'page', 'portfolio', 'balanced', 'favorites', readAvioTemplateLibraryPreferences(preferences)), true);
assert.equal(matchesAvioTemplateLibraryFilters('page-blog', 'page', 'blog', 'balanced', 'favorites', readAvioTemplateLibraryPreferences(preferences)), false);


for (const componentType of ['Button', 'Section', 'Container', 'Image', 'Heading']) {
  const builtIns = getAvioBuiltInStylePresets(componentType);
  assert.ok(builtIns.length > 0, componentType + ' should have built-in style presets.');
  for (const preset of builtIns) assert.equal(validateAvioStylePreset(preset), true, preset.name + ' must be a valid reusable style preset.');
}

const styledPage = createEmptyAvioPageDocument('template_glass_style_test', () => 'template_glass_node');
styledPage.nodes[styledPage.rootNodeId].styles.base = { background: 'var(--avio-background-brandGradient)', backdropFilter: 'blur(18px)' };
styledPage.nodes[styledPage.rootNodeId].meta = { motion: 'fade-up', hover: 'lift' };
assert.equal(validateAvioPageDocument(styledPage).valid, true);
const invalidMotionPage = structuredClone(styledPage);
invalidMotionPage.nodes[invalidMotionPage.rootNodeId].meta = { motion: 'untrusted-animation' as never };
assert.equal(validateAvioPageDocument(invalidMotionPage).valid, false, 'Unknown motion names must be rejected.');
const invalidHoverPage = structuredClone(styledPage);
invalidHoverPage.nodes[invalidHoverPage.rootNodeId].meta = { hover: 'unsafe-hover' as never };
assert.equal(validateAvioPageDocument(invalidHoverPage).valid, false, 'Unknown hover names must be rejected.');
const motionCommandPage = createEmptyAvioPageDocument('template_motion_command_test', () => 'template_motion_command_root');
const motionCommand = applyAvioCommand(motionCommandPage, { type: 'set-meta', nodeId: motionCommandPage.rootNodeId, patch: { motion: 'fade-up', hover: 'lift' } });
assert.equal(motionCommand.document.nodes[motionCommandPage.rootNodeId].meta?.motion, 'fade-up');
assert.equal(motionCommand.document.nodes[motionCommandPage.rootNodeId].meta?.hover, 'lift');
const motionUndo = applyAvioCommand(motionCommand.document, motionCommand.inverse);
assert.equal(motionUndo.document.nodes[motionCommandPage.rootNodeId].meta?.motion, undefined, 'Entrance motion must undo cleanly.');
assert.equal(motionUndo.document.nodes[motionCommandPage.rootNodeId].meta?.hover, undefined, 'Hover interactions must undo cleanly.');

for (const preset of AVIO_SITE_THEME_PRESETS) {
  const applied = applyAvioSiteThemePreset(undefined, preset.id);
  assert.equal(validateAvioSiteTheme(applied).valid, true, preset.name + ' theme preset must validate.');
  assert.equal(applied.colors.primary, preset.theme.colors?.primary, preset.name + ' preset must apply its primary colour.');
}

const darkTheme = applyAvioSiteThemePreset(undefined, 'dark');
assert.equal(darkTheme.colors.background, '#020617');
const theme = createAvioThemeCssVariables();
assert.equal(validateAvioSiteTheme({ backgrounds: { hero: 'linear-gradient(135deg, #172438, #2563eb)' }, effects: { blur: 'blur(18px)' } }).valid, true);
assert.match(theme['--avio-background-brand-gradient'], /^linear-gradient\(/);
assert.equal(theme['--avio-effect-glass-blur'], 'blur(18px)');

console.log('Website Studio template library and global theme validation passed:', counts);
