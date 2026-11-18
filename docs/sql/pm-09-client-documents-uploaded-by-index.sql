-- PM-09: cover the uploaded_by foreign key on client_documents.
-- Additive, low-risk index; apply only after backup/restore and migration-history gates pass.
CREATE INDEX IF NOT EXISTS idx_client_documents_uploaded_by
  ON public.client_documents (uploaded_by);
