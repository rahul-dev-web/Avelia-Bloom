-- Phase 9: private customisation enquiry intake, owner review and per-source rate limiting.
CREATE TABLE public.customisation_rate_limits (
  source_ip_hash text PRIMARY KEY CHECK (source_ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.customisation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code text NOT NULL UNIQUE CHECK (request_code ~ '^AVB-CUS-[0-9]{8}-[A-F0-9]{8}$'),
  request_type text NOT NULL CHECK (request_type IN ('print_artwork','colour_direction','personal_message','other')),
  design_direction text NOT NULL CHECK (design_direction IN ('open','minimal','bold','soft','playful')),
  brief text NOT NULL CHECK (length(btrim(brief)) BETWEEN 8 AND 600),
  customer_name text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 2 AND 100),
  customer_email text CHECK (customer_email IS NULL OR (length(customer_email) <= 254 AND customer_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  customer_phone text CHECK (customer_phone IS NULL OR customer_phone ~ '^\+?[1-9][0-9]{7,14}$'),
  reference_file_path text CHECK (reference_file_path IS NULL OR reference_file_path ~ '^customisations/[A-Za-z0-9._-]+$'),
  privacy_consent boolean NOT NULL CHECK (privacy_consent = true),
  privacy_notice_version text NOT NULL CHECK (length(btrim(privacy_notice_version)) BETWEEN 1 AND 40),
  source_ip_hash text NOT NULL CHECK (source_ip_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewing','quoted','approved','declined','completed','cancelled')),
  quoted_price_paise bigint CHECK (quoted_price_paise IS NULL OR quoted_price_paise >= 0),
  estimated_lead_days integer CHECK (estimated_lead_days IS NULL OR estimated_lead_days BETWEEN 1 AND 180),
  admin_notes text CHECK (admin_notes IS NULL OR length(admin_notes) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customisation_contact_required CHECK (customer_email IS NOT NULL OR customer_phone IS NOT NULL)
);

CREATE INDEX customisation_requests_status_created_idx ON public.customisation_requests (status, created_at DESC);
CREATE INDEX customisation_requests_created_idx ON public.customisation_requests (created_at DESC);

ALTER TABLE public.customisation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customisation_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.customisation_requests FROM anon, authenticated;
REVOKE ALL ON public.customisation_rate_limits FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.customisation_requests TO authenticated;
GRANT ALL ON public.customisation_requests TO service_role;
GRANT ALL ON public.customisation_rate_limits TO service_role;

CREATE POLICY customisation_requests_admin_read ON public.customisation_requests FOR SELECT TO authenticated
  USING ((SELECT private.is_store_admin()));
CREATE POLICY customisation_requests_admin_update ON public.customisation_requests FOR UPDATE TO authenticated
  USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));

CREATE OR REPLACE FUNCTION public.submit_customisation_request(
  p_request_code text, p_request_type text, p_design_direction text, p_brief text,
  p_customer_name text, p_customer_email text, p_customer_phone text,
  p_reference_file_path text, p_privacy_notice_version text, p_source_ip_hash text
)
RETURNS TABLE (id uuid, request_code text)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_request_count integer;
  v_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_request_code !~ '^AVB-CUS-[0-9]{8}-[A-F0-9]{8}$'
    OR p_request_type NOT IN ('print_artwork','colour_direction','personal_message','other')
    OR p_design_direction NOT IN ('open','minimal','bold','soft','playful')
    OR length(btrim(coalesce(p_brief,''))) NOT BETWEEN 8 AND 600
    OR length(btrim(coalesce(p_customer_name,''))) NOT BETWEEN 2 AND 100
    OR (nullif(btrim(coalesce(p_customer_email,'')),'') IS NULL AND nullif(btrim(coalesce(p_customer_phone,'')),'') IS NULL)
    OR (nullif(btrim(coalesce(p_customer_email,'')),'') IS NOT NULL AND (length(p_customer_email) > 254 OR p_customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
    OR (nullif(btrim(coalesce(p_customer_phone,'')),'') IS NOT NULL AND p_customer_phone !~ '^\+?[1-9][0-9]{7,14}$')
    OR (coalesce(p_reference_file_path,'') <> '' AND p_reference_file_path !~ '^customisations/[A-Za-z0-9._-]+$')
    OR p_privacy_notice_version IS NULL
    OR length(btrim(p_privacy_notice_version)) NOT BETWEEN 1 AND 40
    OR p_source_ip_hash !~ '^[0-9a-f]{64}$'
  THEN
    RAISE EXCEPTION 'INVALID_CUSTOMISATION_INPUT' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.customisation_rate_limits WHERE window_started_at < now() - interval '24 hours';
  INSERT INTO public.customisation_rate_limits(source_ip_hash, window_started_at, request_count)
  VALUES (p_source_ip_hash, now(), 1)
  ON CONFLICT (source_ip_hash) DO UPDATE
  SET window_started_at = CASE WHEN public.customisation_rate_limits.window_started_at <= now() - interval '15 minutes' THEN now() ELSE public.customisation_rate_limits.window_started_at END,
      request_count = CASE WHEN public.customisation_rate_limits.window_started_at <= now() - interval '15 minutes' THEN 1 ELSE public.customisation_rate_limits.request_count + 1 END,
      updated_at = now()
  RETURNING request_count INTO v_request_count;
  IF v_request_count > 5 THEN RAISE EXCEPTION 'CUSTOMISATION_RATE_LIMITED' USING ERRCODE = 'P0001'; END IF;

  INSERT INTO public.customisation_requests (
    request_code, request_type, design_direction, brief, customer_name, customer_email,
    customer_phone, reference_file_path, privacy_consent, privacy_notice_version, source_ip_hash
  ) VALUES (
    p_request_code, p_request_type, p_design_direction, btrim(p_brief), btrim(p_customer_name),
    nullif(lower(btrim(coalesce(p_customer_email,''))), ''),
    nullif(regexp_replace(btrim(coalesce(p_customer_phone,'')), '[^0-9+]', '', 'g'), ''),
    nullif(p_reference_file_path, ''), true, btrim(p_privacy_notice_version), p_source_ip_hash
  ) RETURNING customisation_requests.id INTO v_id;
  RETURN QUERY SELECT v_id, p_request_code;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_customisation_request(text,text,text,text,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_customisation_request(text,text,text,text,text,text,text,text,text,text) TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('customisation-files', 'customisation-files', false, 3145728, ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, public = false,
  file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY customisation_files_admin_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'customisation-files' AND (SELECT private.is_store_admin()));

NOTIFY pgrst, 'reload schema';
