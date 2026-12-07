-- Update 30: Thorong La wind warning (7 Dec 2026)
--   • a bell announcement for every member (uses public.announce() from update-12);
--     members with phone/computer notifications on also get it as a push (update-28 trigger)
-- The bell links to /weather-alert/, now repointed to the Discover Parbat article
-- "Thorong La Weather Warning: Extreme Wind and Cold, 7–9 December 2026" (public/_redirects).
-- No email is sent with this one.
--
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run again: the bell notice is only sent once.

do $$
begin
  if not exists (select 1 from public.notifications
                 where kind = 'announcement' and title = '⚠️ Thorong La warning: extreme wind, 7–9 Dec') then
    perform public.announce(
      '⚠️ Thorong La warning: extreme wind, 7–9 Dec',
      'Gusts close to 100 km/h and wind chill near −40°C on Thorong La. Trekkers are turning back and ACAP has issued a notice for Thorong Phedi. Don''t cross before Wed 9 Dec at the earliest; Thu 10 Dec looks like the first calmer day. Wait in Manang, not High Camp.',
      '/weather-alert/'
    );
  end if;
end $$;
