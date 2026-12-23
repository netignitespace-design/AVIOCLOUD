import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const importContracts: Record<string, string[]> = {
  'src/portal/website-builder/engine/export.tsx': [
    "from './AvioSiteRenderer.js'",
    "from './document.js'",
    "from './assets.js'",
    "from './site.js'",
    "from './theme.js'",
    "from './publishedStyles.js'",
  ],
  'src/portal/website-builder/engine/AvioSiteRenderer.tsx': [
    "from './AvioPageRenderer.js'",
    "from './site.js'",
  ],
  'src/portal/website-builder/engine/AvioPageRenderer.tsx': [
    "from './theme.js'",
    "from './document.js'",
    "from './registry.js'",
  ],
};

for (const [file, expectedImports] of Object.entries(importContracts)) {
  const source = await readFile(file, 'utf8');
  for (const specifier of expectedImports) {
    assert.ok(source.includes(specifier), file + ' must use explicit Node ESM import ' + specifier);
  }
}

const routes = await readFile('server/websiteBuilderRoutes.ts', 'utf8');
assert.match(routes, /await import\('\.\/websitePublishingOrchestrator\.js'\)/, 'Preview publishing must be loaded only inside its own route.');
assert.doesNotMatch(routes, /^import .*websitePublishingOrchestrator/m, 'Optional publishing provider imports must not break portal startup.');

console.log('Website publishing renderer Node ESM import contracts passed.');
