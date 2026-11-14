import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { createServer } from 'vite';

const ROOT = process.cwd();

function setupMinimalGlobals(pathname: string) {
  const storage = new Map<string, string>();
  const localStorageMock = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storage.set(k, String(v));
    },
    removeItem: (k: string) => {
      storage.delete(k);
    },
    clear: () => storage.clear(),
  };

  (globalThis as any).localStorage = localStorageMock;
  (globalThis as any).window = {
    location: {
      pathname,
      search: '',
      hash: '',
      origin: 'http://localhost:3000',
      href: `http://localhost:3000${pathname}`,
    },
    history: { pushState: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    scrollTo: () => {},
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  };
  (globalThis as any).document = {
    documentElement: {
      classList: { add: () => {}, remove: () => {} },
    },
    getElementById: () => null,
  };
}

function assertAllHooksBeforeEarlyReturns(relPath: string, fnName: string) {
  const absPath = path.join(ROOT, relPath);
  const code = fs.readFileSync(absPath, 'utf8');
  const lines = code.split('\n');

  const fnStartIdx = lines.findIndex((l) =>
    new RegExp(`export\\s+function\\s+${fnName}\\b`).test(l)
  );
  assert.ok(fnStartIdx !== -1, `Could not find export function ${fnName} in ${relPath}`);

  // Locate opening brace of the function body
  let braceDepth = 0;
  let bodyStarted = false;
  let seenTopLevelEarlyReturn = false;
  let hookCount = 0;
  let insideHookCallbackDepth: number | null = null;
  const violations: Array<{ line: number; text: string }> = [];

  const hookRegex =
    /\b(useState|useEffect|useMemo|useCallback|useRef|useContext|useReducer|useLayoutEffect|usePortalAuth|useTheme|useRouter)\s*(?:<[^>]*>)?\s*\(/g;

  for (let i = fnStartIdx; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const isComment = trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');

    const prevDepth = braceDepth;
    if (!isComment && prevDepth === 1 && /\b(useEffect|useCallback|useMemo)\s*\(/.test(trimmed)) {
      insideHookCallbackDepth = 1;
    }

    if (!isComment) {
      for (const ch of line) {
        if (ch === '{') {
          braceDepth++;
          if (!bodyStarted && braceDepth === 1) {
            bodyStarted = true;
          }
        } else if (ch === '}') {
          braceDepth--;
          if (insideHookCallbackDepth !== null && braceDepth <= insideHookCallbackDepth) {
            insideHookCallbackDepth = null;
          }
        }
      }
    }

    if (!bodyStarted) continue;
    if (braceDepth <= 0 && i > fnStartIdx) break;

    if (!isComment) {
      if (
        insideHookCallbackDepth === null &&
        (prevDepth === 1 || prevDepth === 2) &&
        /^return\b/.test(trimmed)
      ) {
        seenTopLevelEarlyReturn = true;
      }

      if (prevDepth === 1) {
        const matches = line.match(hookRegex);
        if (matches) {
          hookCount += matches.length;
          if (seenTopLevelEarlyReturn) {
            violations.push({ line: i + 1, text: trimmed });
          }
        }
      }
    }
  }

  assert.ok(hookCount > 0, `Expected hooks in ${fnName}`);
  assert.equal(
    violations.length,
    0,
    `Rules of Hooks violation in ${relPath}:${fnName}: hooks called after return: ${JSON.stringify(
      violations
    )}`
  );
  return hookCount;
}

async function run() {
  console.log('=== LEAD PROFILE BLANK SCREEN FIX VERIFICATION ===');

  const leadHooks = assertAllHooksBeforeEarlyReturns(
    'src/admin/pages/LeadDetailView.tsx',
    'LeadDetailView'
  );
  console.log(`  PASS  LeadDetailView: ${leadHooks} top-level hooks strictly before any return`);

  const followupHooks = assertAllHooksBeforeEarlyReturns(
    'src/admin/components/RecordFollowupsPanel.tsx',
    'RecordFollowupsPanel'
  );
  console.log(`  PASS  RecordFollowupsPanel: ${followupHooks} top-level hooks strictly before any return`);

  const leadsHooks = assertAllHooksBeforeEarlyReturns('src/admin/AdminLeads.tsx', 'AdminLeads');
  console.log(`  PASS  AdminLeads: ${leadsHooks} top-level hooks strictly before any return`);

  const portalHooks = assertAllHooksBeforeEarlyReturns('src/admin/AdminPortal.tsx', 'AdminPortal');
  console.log(`  PASS  AdminPortal: ${portalHooks} top-level hooks strictly before any return`);

  setupMinimalGlobals('/admin/crm/leads/11111111-1111-4111-8111-111111111111');
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const [
      { AdminErrorBoundary },
      { ThemeProvider },
      { RouterProvider },
      { PortalAuthProvider },
      { AdminLayout },
      { LeadDetailView },
      { RecordFollowupsPanel },
    ] = await Promise.all([
      vite.ssrLoadModule('/src/admin/components/AdminErrorBoundary.tsx'),
      vite.ssrLoadModule('/src/context/ThemeContext.tsx'),
      vite.ssrLoadModule('/src/router/RouterContext.tsx'),
      vite.ssrLoadModule('/src/context/PortalAuthContext.tsx'),
      vite.ssrLoadModule('/src/admin/AdminLayout.tsx'),
      vite.ssrLoadModule('/src/admin/pages/LeadDetailView.tsx'),
      vite.ssrLoadModule('/src/admin/components/RecordFollowupsPanel.tsx'),
    ]);

    const wrap = (child: React.ReactElement) =>
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(
          RouterProvider,
          null,
          React.createElement(PortalAuthProvider, null, child)
        )
      );

    const leadViewInLayoutHtml = renderToString(
      wrap(
        React.createElement(
          AdminLayout,
          { activeTab: 'pipeline', pageTitle: 'Lead Profile', children: null },
          React.createElement(LeadDetailView, {
            leadId: '11111111-1111-4111-8111-111111111111',
            onBack: () => {},
          })
        )
      )
    );
    assert.ok(
      leadViewInLayoutHtml.includes('AVIOCLOUD') &&
        leadViewInLayoutHtml.includes('Pipeline') &&
        leadViewInLayoutHtml.includes('Back to Sales Pipeline') &&
        leadViewInLayoutHtml.includes('Loading lead profile'),
      'AdminLayout + LeadDetailView renders sidebar, navigation, and loading skeleton'
    );
    console.log('  PASS  AdminLayout + LeadDetailView renders sidebar, navigation, and loading state');

    const emptyIdHtml = renderToString(
      wrap(
        React.createElement(LeadDetailView, {
          leadId: '   ',
          onBack: () => {},
        })
      )
    );
    assert.ok(
      emptyIdHtml.includes('Loading lead profile') || emptyIdHtml.includes('Return to Pipeline'),
      'LeadDetailView renders cleanly even with blank leadId'
    );
    console.log('  PASS  LeadDetailView handles empty/whitespace leadId without crashing');

    const followupsHtml = renderToString(
      wrap(
        React.createElement(RecordFollowupsPanel, {
          recordType: 'lead',
          recordId: '11111111-1111-4111-8111-111111111111',
          recordLabel: 'Acme Corp',
          defaultCategory: 'sales',
        })
      )
    );
    assert.ok(
      followupsHtml.includes('Loading follow-ups') || followupsHtml.includes('Follow-ups'),
      'RecordFollowupsPanel renders cleanly'
    );
    console.log('  PASS  RecordFollowupsPanel renders cleanly');

    const errState = AdminErrorBoundary.getDerivedStateFromError(
      new Error('Simulated child render failure')
    );
    assert.equal(errState.hasError, true);
    assert.equal(errState.errorMessage, 'Simulated child render failure');

    const boundaryInstance = new AdminErrorBoundary({
      children: React.createElement('div', null, 'OK'),
      resetKey: '/admin/crm/leads/123',
      onNavigatePipeline: () => {},
    });
    boundaryInstance.state = errState;
    const fallbackHtml = renderToStaticMarkup(boundaryInstance.render() as React.ReactElement);
    assert.ok(
      fallbackHtml.includes('Unable to display this view') &&
        fallbackHtml.includes('Simulated child render failure') &&
        fallbackHtml.includes('Retry View') &&
        fallbackHtml.includes('Return to Pipeline'),
      'AdminErrorBoundary renders recovery UI with Retry and Return to Pipeline'
    );
    console.log('  PASS  AdminErrorBoundary catches child render errors and exposes recovery controls');

    console.log('ALL LEAD PROFILE BLANK SCREEN FIX CHECKS PASSED.');
  } finally {
    await vite.close();
  }
}

run().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
