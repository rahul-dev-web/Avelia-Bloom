-- Phase 13H: allow authenticated invoice-settings writes to run the GSTIN check constraint.
-- The function exposes only deterministic checksum validation; it does not expose taxpayer records.
GRANT EXECUTE ON FUNCTION private.is_valid_gstin(text) TO authenticated, service_role;
