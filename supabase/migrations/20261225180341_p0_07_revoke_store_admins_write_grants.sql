-- P0-07: remove redundant direct write privileges from signed-in storefront users.
-- Admin membership provisioning remains server/service-role controlled.
-- The authenticated SELECT privilege and existing RLS policies are preserved.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.store_admins FROM authenticated;
