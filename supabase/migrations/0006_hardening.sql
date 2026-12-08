-- 0006: hardening after the codebase review (2026-12-08).
--
-- release_expired_holds() is SECURITY DEFINER and only changes pending
-- reservations whose hold has expired. It is called from inside other
-- security-definer functions (search_availability, create_booking_request,
-- staff functions), which run as the owner and do not need EXECUTE granted
-- to the public roles. There is no pg_cron job, so nothing else calls it.
-- Public callers (anon, authenticated) have no need for it.

revoke all on function public.release_expired_holds() from public, anon, authenticated;
grant execute on function public.release_expired_holds() to service_role;
