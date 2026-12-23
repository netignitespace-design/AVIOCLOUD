import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createExpressApp } from '../server/app.js';
import {
  describeCronPublishWindow,
  formatSastDateTime,
  parseResourceScheduleToUtcIso,
  sanitizeResourceHtml,
  slugifyResourceTitle,
} from '../shared/resources.js';
import { INITIAL_SA_RESOURCE_DEFINITIONS } from '../shared/resourcesSeed.js';
import {
  CANONICAL_PUBLIC_RESOURCE_ARTICLE_COLUMNS,
  CANONICAL_PUBLIC_RESOURCE_SUMMARY_COLUMNS,
  publishDueScheduledArticles,
} from '../server/resourcesService.js';

process.env.NODE_ENV = 'test';
process.env.CRON_SECRET = 'test_cron_secret_resources_cms';

// Ensure isolated in-memory resources tests never hit external Supabase secrets from .env
delete process.env.SUPABASE_URL;
delete process.env.VITE_SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.SUPABASE_ANON_KEY;
delete process.env.SUPABASE_PUBLISHABLE_KEY;
delete process.env.VITE_SUPABASE_ANON_KEY;
delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

async function runTests() {
  console.log('====================================================');
  console.log('AVIO CLOUD — RESOURCES CMS, SEO, CRON & RBAC TESTS');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function check(condition: boolean, description: string) {
    if (condition) {
      console.log(`[PASS] ${description}`);
      passed++;
    } else {
      console.error(`[FAIL] ${description}`);
      failed++;
    }
  }

  // ------------------------------------------------------------------
  // 1. Unit checks: Sanitization, SAST conversion, Seed integrity, Nav constraint
  // ------------------------------------------------------------------
  const xssRaw =
    '<h2>Safe Title</h2><p onclick="alert(1)">Body <a href="javascript:alert(2)">Bad</a> <a href="https://example.com">Ext</a> <a href="/contact">Int</a></p><script>alert(9)</script><iframe src="https://evil.test"></iframe><img src="/resources-covers/web-design.jpg" onerror="fetch(1)" alt="Cover" />';
  const sanitized = sanitizeResourceHtml(xssRaw);
  check(!sanitized.includes('<script'), '1. Sanitizer strips <script> tags');
  check(!sanitized.includes('<iframe'), '2. Sanitizer strips <iframe> tags');
  check(!sanitized.includes('onclick=') && !sanitized.includes('onerror='), '3. Sanitizer strips inline event handlers');
  check(!sanitized.includes('javascript:'), '4. Sanitizer neutralizes javascript: href URLs');
  check(
    sanitized.includes('href="https://example.com" target="_blank" rel="noopener noreferrer"') &&
      sanitized.includes('href="/contact"'),
    '5. Sanitizer preserves safe internal and external links'
  );
  check(sanitized.includes('<img src="/resources-covers/web-design.jpg" alt="Cover" loading="lazy" />'), '6. Sanitizer preserves safe cover images');

  const nestedBypass = sanitizeResourceHtml(
    '<p>Ok</p><scr<script></script>ipt>alert(1)</scr<script></script>ipt><a href="&#106;avascript:alert(1)">Entity</a><a href="/\\evil.com">Slash</a>'
  );
  check(
    !nestedBypass.includes('alert(1)') &&
      !nestedBypass.includes('<script') &&
      !nestedBypass.includes('/\\evil.com') &&
      !nestedBypass.includes('href='),
    '6b. Sanitizer neutralizes nested <script> reconstruction, HTML-entity schemes, and backslash URLs'
  );

  const utcFromSast = parseResourceScheduleToUtcIso({ scheduledDate: '2027-03-15', scheduledTime: '08:00' });
  check(utcFromSast === '2027-03-15T06:00:00.000Z', '7. SAST 08:00 converts deterministically to 06:00 UTC');
  check(formatSastDateTime('2027-03-15T06:00:00.000Z').includes('08:00 SAST'), '8. UTC timestamp formats cleanly in SAST');
  check(describeCronPublishWindow('2027-03-15T06:00:00.000Z').includes('08:00 SAST'), '9. Cron publish window helper discloses 08:00 SAST schedule');

  check(INITIAL_SA_RESOURCE_DEFINITIONS.length === 10, '10. All 10 South African business guides are seeded');
  const combinedSeedText = INITIAL_SA_RESOURCE_DEFINITIONS.map((d) => `${d.title} ${d.excerpt} ${d.bodyHtml}`).join(' ');
  check(!/99\.9%|500\+\s*clients|50\+\s*deployments|guaranteed\s*#1/i.test(combinedSeedText), '11. Seed guides contain no fabricated statistics or unverified guarantees');
  for (const def of INITIAL_SA_RESOURCE_DEFINITIONS) {
    assert.ok(def.featuredImageUrl && fs.existsSync(`public${def.featuredImageUrl}`), `Missing cover asset public${def.featuredImageUrl}`);
  }
  check(true, '12. Every seed cover image exists on disk under /public/resources-covers/');

  const headerSource = fs.readFileSync('src/components/Header.tsx', 'utf8');
  const footerSource = fs.readFileSync('src/components/Footer.tsx', 'utf8');
  check(!headerSource.includes('/resources') && !headerSource.includes('Resources'), '13. Header navigation does NOT contain Resources link');
  check(footerSource.includes('href="/resources"') && footerSource.includes('Resources'), '14. Footer navigation contains Resources link');

  const migrationSql = fs.readFileSync('supabase/migrations/20261127010000_resources_cms.sql', 'utf8');
  check(
    migrationSql.includes('ENABLE ROW LEVEL SECURITY') &&
      migrationSql.includes('FORCE ROW LEVEL SECURITY') &&
      migrationSql.includes("status = 'published'") &&
      migrationSql.includes('published_at IS NOT NULL') &&
      migrationSql.includes('published_at <= timezone'),
    '15. SQL migration enforces RLS and restricts public SELECT to published non-future articles'
  );

  const grantMatch = migrationSql.match(/GRANT SELECT\s*\(([\s\S]*?)\)\s*ON public\.resource_articles TO anon, authenticated;/i);
  const grantedPublicCols = new Set(
    (grantMatch?.[1] || '')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
  );
  const pubArticleCols = CANONICAL_PUBLIC_RESOURCE_ARTICLE_COLUMNS.split(',').map((c) => c.trim());
  const pubSummaryCols = CANONICAL_PUBLIC_RESOURCE_SUMMARY_COLUMNS.split(',').map((c) => c.trim());
  check(
    grantedPublicCols.size === 20 &&
      pubArticleCols.every((col) => grantedPublicCols.has(col)) &&
      pubSummaryCols.every((col) => grantedPublicCols.has(col)),
    '15b. Public Supabase SELECT column lists match least-privilege anon/authenticated column grant'
  );

  check(
    /article_id uuid REFERENCES public\\.resource_articles\\(id\\) ON DELETE SET NULL/i.test(migrationSql) &&
      migrationSql.includes('article_slug text') &&
      migrationSql.includes('article_title text'),
    '15c. Publication history survives hard deletion of its article through retained slug/title snapshots'
  );

  // ------------------------------------------------------------------
  // 2. Integration HTTP checks against Express app
  // ------------------------------------------------------------------
  const app = createExpressApp();
  const server = app.listen(0);
  const address = server.address() as { port: number };
  const baseUrl = `http://localhost:${address.port}`;

  const adminHeaders = {
    Authorization: 'Bearer test_auth_super_admin',
    'x-portal-role': 'admin',
    'Content-Type': 'application/json',
  };
  const clientHeaders = {
    Authorization: 'Bearer test_auth_client_resources',
    'x-portal-role': 'client',
    'Content-Type': 'application/json',
  };

  try {
    // RBAC protection checks
    const unauthList = await fetch(`${baseUrl}/api/portal/admin/resources`);
    check(unauthList.status === 401, '16. Unauthenticated GET /api/portal/admin/resources returns 401');

    const clientList = await fetch(`${baseUrl}/api/portal/admin/resources`, { headers: clientHeaders });
    check(clientList.status === 403, '17. Client-role GET /api/portal/admin/resources returns 403');

    const clientCreate = await fetch(`${baseUrl}/api/portal/admin/resources`, {
      method: 'POST',
      headers: clientHeaders,
      body: JSON.stringify({ title: 'Unauthorized Guide', bodyHtml: '<p>Test body content over forty chars long.</p>' }),
    });
    check(clientCreate.status === 403, '18. Client-role POST /api/portal/admin/resources returns 403');

    // Public baseline list returns the 10 published guides
    const pubListRes = await fetch(`${baseUrl}/api/public/resources?limit=20`);
    const pubListJson = (await pubListRes.json()) as any;
    check(
      pubListRes.status === 200 && pubListJson.success === true && pubListJson.articles?.length === 10,
      '19. Public GET /api/public/resources returns all 10 published guides'
    );

    // Public detail returns full guide + related articles
    const pubDetailRes = await fetch(`${baseUrl}/api/public/resources/website-design-costs-south-africa`);
    const pubDetailJson = (await pubDetailRes.json()) as any;
    check(
      pubDetailRes.status === 200 &&
        pubDetailJson.article?.slug === 'website-design-costs-south-africa' &&
        Array.isArray(pubDetailJson.relatedArticles) &&
        pubDetailJson.relatedArticles.length > 0,
      '20. Public GET /api/public/resources/:slug returns published article and related guides'
    );

    // Create Draft article (with unsafe HTML to verify sanitization on write)
    const draftTitle = 'Automated Accounting Workflows for Cape Town SMEs';
    const draftSlug = slugifyResourceTitle(draftTitle);
    const createDraftRes = await fetch(`${baseUrl}/api/portal/admin/resources`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: draftTitle,
        slug: draftSlug,
        category: 'Business Automation',
        tags: ['Automation', 'South Africa'],
        bodyHtml:
          '<h2>Workflow Foundations</h2><p>South African SMEs can streamline quoting, invoicing, and client onboarding cleanly.<script>alert(1)</script></p>',
        status: 'draft',
      }),
    });
    const createDraftJson = (await createDraftRes.json()) as any;
    check(
      createDraftRes.status === 201 &&
        createDraftJson.article?.status === 'draft' &&
        !String(createDraftJson.article?.bodyHtml || '').includes('<script'),
      '21. Admin creates draft guide and XSS script tags are sanitized on write'
    );
    const draftId = createDraftJson.article.id as string;

    // Duplicate slug rejected cleanly (409)
    const dupRes = await fetch(`${baseUrl}/api/portal/admin/resources`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Duplicate Slug Attempt',
        slug: draftSlug,
        bodyHtml: '<p>Sufficient body length for validation checking here.</p>',
      }),
    });
    check(dupRes.status === 409, '22. Duplicate slug creation returns 409 Conflict');

    // Reserved slug rejected (400)
    const reservedRes = await fetch(`${baseUrl}/api/portal/admin/resources`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Reserved Slug Attempt',
        slug: 'admin',
        bodyHtml: '<p>Sufficient body length for validation checking here.</p>',
      }),
    });
    check(reservedRes.status === 400, '23. Reserved slug creation returns 400 Validation Error');

    // Oversized bodyHtml (> 80,000 chars) rejected cleanly
    const oversizedRes = await fetch(`${baseUrl}/api/portal/admin/resources`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Oversized Body Test',
        bodyHtml: `<p>${'a'.repeat(85000)}</p>`,
      }),
    });
    check(oversizedRes.status === 400, '23b. Oversized bodyHtml (>80,000 chars) returns 400 Validation Error');

    // Draft strictly hidden from public API & sitemap
    const hiddenDraftDetail = await fetch(`${baseUrl}/api/public/resources/${draftSlug}`);
    const hiddenDraftList = await fetch(`${baseUrl}/api/public/resources?q=Automated+Accounting+Workflows`);
    const hiddenDraftListJson = (await hiddenDraftList.json()) as any;
    const sitemapBefore = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    check(
      hiddenDraftDetail.status === 404 &&
        hiddenDraftListJson.articles?.length === 0 &&
        !sitemapBefore.includes(draftSlug),
      '24. Draft guide is strictly invisible on public endpoints and excluded from /sitemap.xml'
    );

    // Past schedule date rejected (400)
    const pastSchedRes = await fetch(`${baseUrl}/api/portal/admin/resources/${draftId}/schedule`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ scheduledDate: '2020-01-01', scheduledTime: '08:00' }),
    });
    check(pastSchedRes.status === 400, '25. Scheduling in the past is rejected with 400');

    // Create two more drafts for multi-select Bulk Scheduling test
    const bulkDraftIds: string[] = [draftId];
    for (const title of ['Bulk Guide Beta South Africa', 'Bulk Guide Gamma South Africa']) {
      const r = await fetch(`${baseUrl}/api/portal/admin/resources`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title,
          category: 'Digital Strategy',
          bodyHtml: '<p>Detailed operational guide written specifically for South African digital teams.</p>',
          status: 'draft',
        }),
      });
      const j = (await r.json()) as any;
      assert.equal(r.status, 201);
      bulkDraftIds.push(j.article.id);
    }

    // Bulk Schedule with distinct SAST/UTC timestamps per selected article
    const now = Date.now();
    const t1Iso = new Date(now + 250).toISOString(); // becomes due in 250ms for real-time cron run check
    const t2Iso = new Date(now + 4 * 60 * 60 * 1000).toISOString(); // +4h
    const t3Iso = new Date(now + 48 * 60 * 60 * 1000).toISOString(); // +48h

    const bulkRes = await fetch(`${baseUrl}/api/portal/admin/resources/bulk-schedule`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        items: [
          { articleId: bulkDraftIds[0], scheduledAt: t1Iso },
          { articleId: bulkDraftIds[1], scheduledAt: t2Iso },
          { articleId: bulkDraftIds[2], scheduledAt: t3Iso },
        ],
      }),
    });
    const bulkJson = (await bulkRes.json()) as any;
    check(
      bulkRes.status === 200 && bulkJson.updatedCount === 3 && bulkJson.articles.every((a: any) => a.status === 'scheduled'),
      '26. Multi-article bulk schedule sets distinct SAST/UTC timestamps for all 3 selected guides'
    );

    // Duplicate IDs rejected on bulk-schedule
    const dupBulkRes = await fetch(`${baseUrl}/api/portal/admin/resources/bulk-schedule`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        items: [
          { articleId: bulkDraftIds[0], scheduledAt: t1Iso },
          { articleId: bulkDraftIds[0], scheduledAt: t2Iso },
        ],
      }),
    });
    check(dupBulkRes.status === 400, '27. Bulk schedule rejects duplicate article IDs');

    // Scheduled article strictly invisible publicly before release
    const schedPublicCheck = await fetch(`${baseUrl}/api/public/resources/${draftSlug}`);
    check(schedPublicCheck.status === 404, '28. Scheduled guide remains inaccessible publicly (404) before release time');

    // Calendar returns scheduled & published events in SAST month
    const calMonth = t3Iso.slice(0, 7);
    const calRes = await fetch(`${baseUrl}/api/portal/admin/resources/calendar?month=${calMonth}`, {
      headers: adminHeaders,
    });
    const calJson = (await calRes.json()) as any;
    check(
      calRes.status === 200 &&
        calJson.timezone === 'Africa/Johannesburg' &&
        calJson.events?.some((ev: any) => ev.articleId === bulkDraftIds[2] && ev.eventType === 'scheduled'),
      '29. Editorial calendar returns scheduled events in Africa/Johannesburg timezone'
    );

    // Cancel schedule returns article back to draft
    const cancelRes = await fetch(`${baseUrl}/api/portal/admin/resources/${bulkDraftIds[1]}/cancel-schedule`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const cancelJson = (await cancelRes.json()) as any;
    check(
      cancelRes.status === 200 && cancelJson.article?.status === 'draft' && cancelJson.article?.scheduledAt === null,
      '30. Cancelling schedule reverts article cleanly to draft'
    );

    // Daily cron endpoint rejects unauthenticated invocations
    const unauthCron = await fetch(`${baseUrl}/api/cron/run-daily-operations`);
    check(unauthCron.status === 401, '31. Unauthenticated /api/cron/run-daily-operations returns 401');

    // Wait 350ms so t1Iso is due at real wall-clock time, then run automated queue endpoint
    await new Promise((resolve) => setTimeout(resolve, 350));
    const cronFirstRes = await fetch(`${baseUrl}/api/portal/admin/resources/run-scheduled-check`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const cronFirstRun = (await cronFirstRes.json()) as any;
    check(
      cronFirstRes.status === 200 &&
        cronFirstRun.publishedCount === 1 &&
        cronFirstRun.publishedSlugs.includes(draftSlug),
      '32. Due scheduled article auto-publishes while future-scheduled guide stays queued'
    );

    // Idempotent second run produces 0 duplicate publications
    const cronSecondRun = await publishDueScheduledArticles(null);
    check(cronSecondRun.publishedCount === 0, '33. Re-running scheduled publish check is idempotent (0 duplicates)');

    // Newly auto-published article is now visible publicly and in /sitemap.xml
    const pubNowRes = await fetch(`${baseUrl}/api/public/resources/${draftSlug}`);
    const sitemapAfter = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    check(
      pubNowRes.status === 200 && sitemapAfter.includes(`/resources/${draftSlug}`),
      '34. Auto-published guide appears immediately on /api/public/resources/:slug and /sitemap.xml'
    );

    // Unpublish, reschedule, and confirm publishedAt updates cleanly upon re-publish
    const unpubRes = await fetch(`${baseUrl}/api/portal/admin/resources/${draftId}/unpublish`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const reschedIso = new Date(Date.now() + 250).toISOString();
    const reschedRes = await fetch(`${baseUrl}/api/portal/admin/resources/${draftId}/schedule`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ scheduledAt: reschedIso }),
    });
    const reschedJson = (await reschedRes.json()) as any;
    check(
      reschedRes.status === 200 && reschedJson.article?.publishedAt === null,
      '34b. Re-scheduling a previously unpublished article clears stale publishedAt'
    );
    await new Promise((resolve) => setTimeout(resolve, 350));
    const republishCron = await publishDueScheduledArticles(null);
    check(republishCron.publishedSlugs.includes(draftSlug), '34c. Re-scheduled article auto-publishes via cron');

    const unpubAgainRes = await fetch(`${baseUrl}/api/portal/admin/resources/${draftId}/unpublish`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const archRes = await fetch(`${baseUrl}/api/portal/admin/resources/${draftId}/archive`, {
      method: 'POST',
      headers: adminHeaders,
    });
    check(unpubRes.status === 200 && unpubAgainRes.status === 200 && archRes.status === 200, '35. Unpublish and archive lifecycle transitions succeed');

    const archivedPublicCheck = await fetch(`${baseUrl}/api/public/resources/${draftSlug}`);
    check(archivedPublicCheck.status === 404, '36. Archived guide is immediately removed from public API (404)');

    // Clean up test articles
    for (const id of bulkDraftIds) {
      const delRes = await fetch(`${baseUrl}/api/portal/admin/resources/${id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      });
      assert.equal(delRes.status, 200);
    }

    // Sitemap & Robots checks
    const robotsText = await (await fetch(`${baseUrl}/robots.txt`)).text();
    check(
      robotsText.includes('Disallow: /admin') &&
        robotsText.includes('Disallow: /portal') &&
        robotsText.includes('Disallow: /affiliate/') &&
        robotsText.includes('Disallow: /checkout') &&
        robotsText.includes('Disallow: /login') &&
        robotsText.includes('Sitemap:') &&
        sitemapAfter.startsWith('<?xml'),
      '37. /robots.txt disallows private portals/auth/APIs and /sitemap.xml returns valid XML sitemap'
    );
  } catch (err) {
    console.error('Fatal error during Resources CMS test run:', err);
    failed++;
  } finally {
    server.close();
  }

  console.log('\n----------------------------------------------------');
  console.log(`RESOURCES CMS TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('----------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
