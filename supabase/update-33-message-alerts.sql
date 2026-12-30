-- Update 33: admin alerts for agencies and mass messaging (private messages)
-- ─────────────────────────────────────────────────────────────
-- Two 🔔 admin alerts, checked automatically each time a member sends a private message:
--   • "Possible guide or agency": the message mentions an agency (several languages) or the sender says
--     they are a guide / company. The alert shows only the matched words, not the message.
--   • "Messaging many people": the sender has messaged 4 or more different people in 12 hours.
-- Each alert comes at most once per member every 12 hours (public.alert_admins() from update 22) and links
-- to their profile. Nothing is blocked automatically, and admins' own messages are ignored.
-- The "more than 5 new people in 24 hours" limit and alert from update 22 stay as they are.
-- Needs updates 22 and 24 first. Applied to the live database on 30 Dec 2026. Safe to run again.

create or replace function public.agency_phrase(txt text)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select regexp_substr(txt,
    '(?:\m(?:agency|agencies|agencia|agencias|agentur|agenturen|agence|agences|agenzia)\M|एजेन्सी|एजेंसी|סוכנות|旅行社'
    || '|\m(?:i\s*am|i\s*[''’]?\s*m|we\s*are|we\s*[''’]\s*re)\s+(?:also\s+)?(?:(?:an?|the)\s+)?(?:(?!(?:with|without|and|for|in|to|no|not|solo|need|who|a|an|the|my|our|your|open|going|looking|hiring|booking|getting|taking|using|thinking|considering|planning|searching|bringing|having|sharing|joining|arranging|finding)\M)[[:alnum:]-]+\s+){0,3}(?:guide|guides|porter-guide|tour operator|trekking company|travel company|tour company)\M'
    || '|\mwork(?:ing|ed)?\s+as\s+(?:an?\s+)?(?:[[:alnum:]-]+\s+){0,3}guide\M'
    || '|\m(?:my|our)\s+(?:own\s+)?(?:trekking\s+|travel\s+|tour\s+)?company\M'
    || '|\mlicen[sc]ed\s+(?:[[:alnum:]-]+\s+){0,2}(?:partner|operator|company)\M'
    || '|\mma\s+(?:[[:alnum:]-]+\s+){0,2}guide\s+h(?:o|u|un|oon)\M)',
    1, 1, 'i');
$function$;

create or replace function public.alert_message_activity()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  myname text;
  phrase text;
  n int;
begin
  if exists (select 1 from public.admins where user_id = new.sender_id) then return new; end if;
  select display_name into myname from public.profiles where id = new.sender_id;

  phrase := public.agency_phrase(new.body);
  if phrase is not null then
    perform public.alert_admins(
      'Possible guide or agency',
      coalesce(myname, 'A member') || ' wrote "' || left(phrase, 100) || '" in a private message. Check if they are advertising.',
      '/trekker/?id=' || new.sender_id::text, new.sender_id);
  end if;

  select count(distinct conversation_id) into n from public.messages
   where sender_id = new.sender_id and created_at > now() - interval '12 hours';
  if n >= 4 then
    perform public.alert_admins(
      'Messaging many people',
      coalesce(myname, 'A member') || ' has messaged ' || n || ' different people in 12 hours. Check their profile for spam.',
      '/trekker/?id=' || new.sender_id::text, new.sender_id);
  end if;
  return new;
exception when others then
  return new;   -- an alert problem must never stop a message being sent
end;
$function$;

revoke all on function public.agency_phrase(text) from public, anon, authenticated;
revoke all on function public.alert_message_activity() from public, anon, authenticated;

create or replace trigger messages_admin_alert after insert on public.messages
  for each row execute function public.alert_message_activity();
