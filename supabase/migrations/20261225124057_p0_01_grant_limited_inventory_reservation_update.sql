-- P0-01: allow the SECURITY INVOKER payment-review RPC to update only
-- the reservation lifecycle columns it uses. RLS remains the authorization gate.
GRANT UPDATE (
  reservation_status,
  consumed_at,
  released_at,
  updated_at
)
ON TABLE public.inventory_reservations
TO authenticated;
