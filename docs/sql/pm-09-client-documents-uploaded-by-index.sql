-- PM-09: cover the uploaded_by foreign key on client_documents.
-- Applied to production on 2026-11-18 as migration 20261118034952.
CREATE INDEX IF NOT EXISTS idx_client_documents_uploaded_by
  ON public.client_documents (uploaded_by);
