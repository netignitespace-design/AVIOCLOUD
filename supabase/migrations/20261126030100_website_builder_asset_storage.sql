-- Private AVIO website media storage.
-- Uploads use short-lived signed upload URLs issued by the authenticated server.
-- The bucket is private; browser clients receive only object-scoped signed tokens/URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-assets',
  'website-assets',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
)
on conflict (id) do update
set public = false,
    file_size_limit = 20971520,
    allowed_mime_types = excluded.allowed_mime_types;

-- No anon/authenticated storage.objects policies are created. All listing,
-- signing, finalisation and deletion flows are mediated by the AVIO server.
