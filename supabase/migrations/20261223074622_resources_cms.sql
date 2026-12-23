-- AVIO CLOUD — Migration: Resources, Articles, SEO & Content Management System
-- Forward-only additive migration. Applied to production 2026-12-23; Supabase migration ledger version 20261223074622.
-- No new Supabase Storage buckets are created by this migration.

BEGIN;

-- 1. Core editorial articles table
CREATE TABLE IF NOT EXISTS public.resource_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 220),
  slug text NOT NULL UNIQUE CHECK (
    slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    AND char_length(slug) BETWEEN 2 AND 160
  ),
  excerpt text NOT NULL DEFAULT '' CHECK (char_length(excerpt) <= 600),
  body_html text NOT NULL DEFAULT '' CHECK (octet_length(body_html) <= 524288),
  featured_image_url text CHECK (
    featured_image_url IS NULL OR char_length(featured_image_url) <= 600
  ),
  image_alt text NOT NULL DEFAULT '' CHECK (char_length(image_alt) <= 300),
  author_name text NOT NULL DEFAULT 'AVIO CLOUD Editorial' CHECK (
    char_length(btrim(author_name)) BETWEEN 1 AND 120
  ),
  author_id uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  category text NOT NULL DEFAULT 'Digital Strategy' CHECK (
    char_length(btrim(category)) BETWEEN 1 AND 80
  ),
  tags text[] NOT NULL DEFAULT '{}'::text[],
  seo_title text NOT NULL DEFAULT '' CHECK (char_length(seo_title) <= 160),
  seo_description text NOT NULL DEFAULT '' CHECK (char_length(seo_description) <= 320),
  canonical_url text NOT NULL DEFAULT '' CHECK (char_length(canonical_url) <= 500),
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'scheduled', 'published', 'archived')
  ),
  is_featured boolean NOT NULL DEFAULT false,
  scheduled_at timestamptz,
  published_at timestamptz,
  reading_time_minutes integer NOT NULL DEFAULT 1 CHECK (
    reading_time_minutes BETWEEN 1 AND 120
  ),
  related_article_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT resource_articles_scheduled_requires_timestamp CHECK (
    status <> 'scheduled' OR scheduled_at IS NOT NULL
  ),
  CONSTRAINT resource_articles_published_requires_timestamp CHECK (
    status <> 'published' OR published_at IS NOT NULL
  ),
  CONSTRAINT resource_articles_tags_max_len CHECK (
    cardinality(tags) <= 12
  ),
  CONSTRAINT resource_articles_related_max_len CHECK (
    cardinality(related_article_ids) <= 6
  )
);

CREATE INDEX IF NOT EXISTS idx_resource_articles_status_published
  ON public.resource_articles (status, published_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_resource_articles_scheduled_due
  ON public.resource_articles (scheduled_at ASC)
  WHERE status = 'scheduled';

CREATE INDEX IF NOT EXISTS idx_resource_articles_category_status
  ON public.resource_articles (category, status);

CREATE INDEX IF NOT EXISTS idx_resource_articles_tags_gin
  ON public.resource_articles USING gin (tags);

CREATE INDEX IF NOT EXISTS idx_resource_articles_author_id
  ON public.resource_articles (author_id);

CREATE INDEX IF NOT EXISTS idx_resource_articles_created_by
  ON public.resource_articles (created_by);

CREATE INDEX IF NOT EXISTS idx_resource_articles_updated_by
  ON public.resource_articles (updated_by);

DROP TRIGGER IF EXISTS set_resource_articles_updated_at ON public.resource_articles;
CREATE TRIGGER set_resource_articles_updated_at
  BEFORE UPDATE ON public.resource_articles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Immutable revision snapshots (server-only)
CREATE TABLE IF NOT EXISTS public.resource_article_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.resource_articles(id) ON DELETE CASCADE,
  revision_number integer NOT NULL CHECK (revision_number > 0),
  title text NOT NULL,
  slug text NOT NULL,
  excerpt text NOT NULL DEFAULT '',
  body_html text NOT NULL DEFAULT '' CHECK (octet_length(body_html) <= 524288),
  status text NOT NULL CHECK (status IN ('draft', 'scheduled', 'published', 'archived')),
  change_note text,
  editor_name text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT resource_article_revisions_unique UNIQUE (article_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_resource_article_revisions_article
  ON public.resource_article_revisions (article_id, revision_number DESC);

CREATE INDEX IF NOT EXISTS idx_resource_article_revisions_created_by
  ON public.resource_article_revisions (created_by);

-- 3. Publication & cron audit logs (server-only)
CREATE TABLE IF NOT EXISTS public.resource_publication_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid REFERENCES public.resource_articles(id) ON DELETE SET NULL,
  article_slug text,
  article_title text,
  action text NOT NULL CHECK (
    action IN (
      'published_manual',
      'published_cron',
      'scheduled',
      'rescheduled',
      'schedule_cancelled',
      'unpublished',
      'archived',
      'restored',
      'cron_failed'
    )
  ),
  trigger_source text NOT NULL DEFAULT 'admin' CHECK (
    trigger_source IN ('admin', 'cron', 'system')
  ),
  status text NOT NULL DEFAULT 'succeeded' CHECK (
    status IN ('succeeded', 'failed', 'skipped')
  ),
  scheduled_for timestamptz,
  executed_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  error_message text,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_resource_publication_logs_article
  ON public.resource_publication_logs (article_id, executed_at DESC);

CREATE INDEX IF NOT EXISTS idx_resource_publication_logs_executed
  ON public.resource_publication_logs (executed_at DESC);

CREATE INDEX IF NOT EXISTS idx_resource_publication_logs_actor
  ON public.resource_publication_logs (actor_user_id);

-- 4. Strict Row Level Security & Least-Privilege Grants
ALTER TABLE public.resource_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_articles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.resource_article_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_article_revisions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.resource_publication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_publication_logs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.resource_articles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.resource_article_revisions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.resource_publication_logs FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.resource_articles TO service_role;
GRANT ALL ON TABLE public.resource_article_revisions TO service_role;
GRANT ALL ON TABLE public.resource_publication_logs TO service_role;

-- Public/authenticated read access is strictly column-scoped and restricted to
-- currently published articles (never drafts, scheduled, archived, or future-dated).
GRANT SELECT (
  id,
  title,
  slug,
  excerpt,
  body_html,
  featured_image_url,
  image_alt,
  author_name,
  category,
  tags,
  seo_title,
  seo_description,
  canonical_url,
  status,
  is_featured,
  published_at,
  reading_time_minutes,
  related_article_ids,
  created_at,
  updated_at
) ON public.resource_articles TO anon, authenticated;

DROP POLICY IF EXISTS "Public can read published resource articles" ON public.resource_articles;
CREATE POLICY "Public can read published resource articles"
  ON public.resource_articles
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    AND published_at IS NOT NULL
    AND published_at <= timezone('utc'::text, now())
  );

COMMENT ON TABLE public.resource_articles IS
  'AVIO CLOUD editorial articles and guides. Drafts, scheduled, and archived rows are hidden from non-admin/public roles via RLS and server API checks.';
COMMENT ON TABLE public.resource_article_revisions IS
  'Server-only editorial revision snapshots for resource articles.';
COMMENT ON TABLE public.resource_publication_logs IS
  'Server-only audit log of manual and daily-cron resource publications and schedule changes.';

COMMIT;
