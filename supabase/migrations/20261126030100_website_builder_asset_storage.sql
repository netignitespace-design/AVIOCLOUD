-- AVIO website media storage (public read, server-authorised write).
-- Uploads use short-lived signed upload URLs issued by the authenticated server.
-- Website images are public website content; uploads and metadata changes remain server-authorised.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-assets',
  'website-assets',
  true,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
)
on conflict (id) do update
set public = true,
    file_size_limit = 20971520,
    allowed_mime_types = excluded.allowed_mime_types;

-- No anon/authenticated write policies are created. Signed upload tokens are
-- issued by the AVIO server; public read is intentional for published websites.
