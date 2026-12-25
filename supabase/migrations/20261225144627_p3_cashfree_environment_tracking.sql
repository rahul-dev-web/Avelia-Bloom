ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS cashfree_mode text
  CHECK (cashfree_mode IS NULL OR cashfree_mode IN ('sandbox','production'));
