-- Update 31: "How was your trek?" emails
-- A few days after a member's trek dates have passed, they get one email asking them to
-- share their experience as a Guide in the Community.
--   • trips.review_nudged_at – when that email went out for this post (never twice)
--   • public.send_trek_done_emails() – picks who is due and calls the trek-done-email function
--   • pg_cron runs it every day at 09:15 Nepal time (03:30 UTC)
-- Who gets it: trek finished 2–10 days ago (end date, or start date + that trek's typical days if no end date),
-- posted before the trek started, email_replies on, not banned, and no Guide of their own for
-- that trek since the trek started. At most one email per member per day.
--
-- Run once in Supabase: SQL Editor → New query → paste → Run (after update-30). Safe to run again.

alter table public.trips add column if not exists review_nudged_at timestamptz;

create table if not exists public.trek_days (
  trek text primary key,
  days smallint not null check (days between 1 and 40)
);
alter table public.trek_days enable row level security;
-- Typical days per trek, used to guess when a trek ends if the post has no end date.
-- Six set by Sameer (Mardi 5, Kokhe Danda 5, Poon Hill 5, Annapurna I Base Camp 4, ABC 8, Everest Base Camp 15);
-- the rest are the upper end of each trek's day range on the site. Edit here to change.
insert into public.trek_days (trek, days) values
  ('annapurna-base-camp', 8),
  ('annapurna-circuit', 18),
  ('poon-hill', 5),
  ('muldai-viewpoint', 6),
  ('mardi-himal', 5),
  ('khopra-danda', 8),
  ('mohare-danda', 6),
  ('kokhe-danda', 5),
  ('nar-phu-valley', 14),
  ('upper-mustang', 17),
  ('annapurna-north-base-camp', 4),
  ('khumai-korchon', 5),
  ('kori-kapuche-karpu', 7),
  ('panchase', 4),
  ('everest-base-camp', 15),
  ('gokyo-lakes', 13),
  ('three-passes', 21),
  ('everest-view-trek', 7),
  ('pikey-peak', 7),
  ('manaslu-circuit', 18),
  ('tsum-valley', 16),
  ('meme-pokhari', 8),
  ('langtang-valley', 10),
  ('gosaikunda', 8),
  ('tamang-heritage-trail', 8),
  ('helambu', 8),
  ('panch-pokhari', 8),
  ('ama-yangri', 5),
  ('nagarkot-chisapani', 3),
  ('kanchenjunga-base-camp', 24),
  ('makalu-base-camp', 20),
  ('timbung-pokhari', 7),
  ('rara-lake', 10),
  ('shey-phoksundo', 12),
  ('upper-dolpo', 28),
  ('limi-valley', 20),
  ('api-himal-base-camp', 16),
  ('saipal-base-camp', 18),
  ('badimalika', 8),
  ('ramaroshan', 5),
  ('dhaulagiri-circuit', 18),
  ('dhorpatan', 14),
  ('rukum-rolpa', 14)
on conflict (trek) do update set days = excluded.days;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.trek_done_date(t public.trips)
returns date language sql stable set search_path = public as $$
  select coalesce(t.end_date, t.start_date + coalesce((select d.days from public.trek_days d where d.trek = t.trek), 12) - 1)
$$;

create or replace function public.send_trek_done_emails()
returns int language plpgsql security definer set search_path = public as $$
declare
  s text; r record; n int := 0;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'reply_alert_secret' limit 1;
  for r in
    select distinct on (t.user_id) t.id, t.user_id
    from public.trips t
    join public.profiles p on p.id = t.user_id
    where t.review_nudged_at is null
      and public.trek_done_date(t) between current_date - 10 and current_date - 2
      and t.created_at::date <= t.start_date
      and p.email_replies
      and not exists (select 1 from public.bans b where b.user_id = t.user_id)
      and not exists (select 1 from public.questions q
                      where q.user_id = t.user_id and q.kind = 'guide' and q.trek = t.trek
                        and q.created_at >= t.start_date)
    order by t.user_id, public.trek_done_date(t) desc
  loop
    perform net.http_post(
      url     := 'https://waorryrsgdfvhujreuvq.supabase.co/functions/v1/trek-done-email',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', s),
      body    := jsonb_build_object('trip_id', r.id)
    );
    -- mark this post and the member's other finished posts so nobody is emailed twice
    update public.trips set review_nudged_at = now()
      where user_id = r.user_id and review_nudged_at is null and public.trek_done_date(trips) <= current_date - 2;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.send_trek_done_emails() from public, anon, authenticated;

-- Treks that finished more than 10 days ago never get this email
update public.trips set review_nudged_at = now()
  where review_nudged_at is null and public.trek_done_date(trips) < current_date - 10;

select cron.unschedule('trek-done-emails') where exists (select 1 from cron.job where jobname = 'trek-done-emails');
select cron.schedule('trek-done-emails', '30 3 * * *', $$select public.send_trek_done_emails()$$);
