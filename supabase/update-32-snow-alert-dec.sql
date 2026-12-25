-- Update 32: Snow alert, 27–29 Dec 2026
--   • a bell announcement for every member (uses public.announce() from update-12);
--     members with phone/computer notifications on also get it as a push (update-28 trigger)
-- The bell links to /weather-alert/, now repointed to the Discover Parbat article
-- "Nepal Trekking Weather, 26–31 December 2026: Snow, Then Deep Cold" (public/_redirects).
-- No email is sent with this one.
--
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run again: the bell notice is only sent once.

do $$
begin
  if not exists (select 1 from public.notifications
                 where kind = 'announcement' and title = '❄️ Snow alert: Sun 27 – Tue 29 Dec, then deep cold') then
    perform public.announce(
      '❄️ Snow alert: Sun 27 – Tue 29 Dec, then deep cold',
      '10–20 cm of new snow likely on the high Annapurna routes on Tuesday, less in Everest and Langtang. Don''t cross Thorong La or walk Deurali–MBC on Tue 29 Dec, and give fresh snow a day or two to settle. Wed 30 Dec is clear but very cold, down to −27°C at Thorong La. Snow depth is still uncertain, so check the day-by-day forecast before you go.',
      '/weather-alert/'
    );
  end if;
end $$;
