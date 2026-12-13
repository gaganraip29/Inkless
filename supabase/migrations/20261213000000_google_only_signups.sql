-- For "Continue with Google". Google's first sign-in needs "Allow new users to sign up" turned on, which would
-- also let anyone with the public anon key create e-mail accounts directly. This hook lets only Google sign-ups
-- through. PIN accounts are not affected: pin-auth makes them with the admin API, which does not run this hook.
--
-- Run it, then enable it in the dashboard (Authentication -> Auth Hooks -> Before User Created)
-- BEFORE turning sign-ups on.

create or replace function public.before_user_created_google_only(event jsonb) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if event->'user'->'app_metadata'->>'provider' = 'google' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Sign-up is not allowed.'));
end $$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.before_user_created_google_only(jsonb) to supabase_auth_admin;
revoke execute on function public.before_user_created_google_only(jsonb) from authenticated, anon, public;
