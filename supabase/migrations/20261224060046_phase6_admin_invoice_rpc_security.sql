-- Keep the invoice orchestration RPC private to database-authorised store admins.
-- It runs as the owner so it can call the private sequence/queue function; the
-- explicit Auth + store_admins check remains inside the function body.
ALTER FUNCTION public.admin_issue_invoice(uuid) SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.admin_issue_invoice(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_issue_invoice(uuid) TO authenticated;
