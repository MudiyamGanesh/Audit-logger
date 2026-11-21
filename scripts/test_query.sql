-- 1. PROFILES & LEGACY USER MAPPING
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER'
    CONSTRAINT chk_profiles_role CHECK (role IN ('ADMIN', 'AUDITOR', 'USER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CONSTRAINT chk_profiles_status CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED')),
  legacy_user_id INT NULL UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.legacy_user_mapping (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_user_id INT NOT NULL UNIQUE,
  supabase_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  legacy_name TEXT NOT NULL,
  legacy_email TEXT NOT NULL,
  legacy_role TEXT NOT NULL DEFAULT 'MEMBER',
  migration_status TEXT NOT NULL DEFAULT 'PENDING_INVITATION'
    CONSTRAINT chk_migration_status CHECK (migration_status IN ('PENDING_INVITATION', 'INVITED', 'CLAIMED', 'HISTORICAL_ONLY')),
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  mapped_at TIMESTAMPTZ NULL
);

-- 2. DOCUMENTS & VERSIONS & ATTACHMENTS
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  content TEXT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CONSTRAINT chk_documents_status CHECK (status IN ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED')),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  legacy_created_by INT NULL,
  deleted_at TIMESTAMPTZ NULL,
  deleted_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_documents_updated_at ON public.documents;
CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NULL,
  status TEXT NOT NULL,
  author_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  change_summary TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_document_version UNIQUE (document_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.document_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  bucket_id TEXT NOT NULL DEFAULT 'document-attachments',
  storage_path TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  checksum TEXT NULL,
  uploader_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
