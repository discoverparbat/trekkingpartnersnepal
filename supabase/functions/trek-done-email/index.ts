// Supabase Edge Function: trek-done-email (20 Dec 2026)
// "How was your trek?" – sent once, a few days after a member's trek dates have passed,
// asking them to share their experience as a Guide in the Community.
// Called daily from SQL (public.send_trek_done_emails, pg_cron) with the reply_alert_secret:
//   body { "trip_id": "..." }
// Test: body { "trip_id": "...", "test_to": "you@example.com" } sends that trip's email to test_to only.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = 'https://trekkingpartnersnepal.com';
const FROM = 'Sameer at Trekking Partners Nepal <hello@trekkingpartnersnepal.com>';
const REPLY_TO = 'hello@trekkingpartnersnepal.com';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const trekName = (slug: string) => slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const p = (html: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5">${html}</p>`;
const button = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;background:#f0712c;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">${label}</a>`;

function shell(body: string, footer: string) {
  return `<!doctype html><html><body style="margin:0;background:#f2f8ff;font-family:Arial,Helvetica,sans-serif;color:#0f1d33">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f8ff;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #d6e3f3;border-radius:14px">
<tr><td style="background:#081634;color:#ffffff;padding:18px 24px;border-radius:14px 14px 0 0;font-weight:bold;font-size:16px">Trekking Partners Nepal</td></tr>
<tr><td style="padding:24px">${body}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #d6e3f3;font-size:12px;color:#55657d;line-height:1.5">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  const { data: ok } = await db.rpc('check_alert_secret', { s: req.headers.get('x-alert-secret') ?? '' });
  if (!ok) return new Response('forbidden', { status: 403 });
  const { trip_id, test_to } = await req.json().catch(() => ({}));
  if (!trip_id) return new Response('bad request', { status: 400 });

  const { data: t } = await db.from('trips').select('id, user_id, trek, start_date, end_date').eq('id', trip_id).maybeSingle();
  if (!t) return new Response('no trip', { status: 404 });

  const [{ data: prof }, { data: u }, { data: ban }, { count: guides }] = await Promise.all([
    db.from('profiles').select('display_name, email_replies, unsub_token').eq('id', t.user_id).maybeSingle(),
    db.auth.admin.getUserById(t.user_id),
    db.from('bans').select('user_id').eq('user_id', t.user_id).maybeSingle(),
    db.from('questions').select('id', { count: 'exact', head: true })
      .eq('user_id', t.user_id).eq('kind', 'guide').eq('trek', t.trek).gte('created_at', t.start_date),
  ]);
  const to = test_to || u?.user?.email;
  if (!test_to && (!to || ban || !prof?.email_replies || (guides ?? 0) > 0)) return new Response('skipped');

  // In a test, don't show a member's name or their real unsubscribe link
  const name = test_to ? 'Sameer' : (prof?.display_name || 'there').split(' ')[0];
  const trek = trekName(t.trek).replace(/ Trek$/, '');
  const { data: td } = await db.from('trek_days').select('days').eq('trek', t.trek).maybeSingle();
  const done = t.end_date ?? new Date(Date.parse(t.start_date + 'T00:00:00Z') + ((td?.days ?? 12) - 1) * 864e5).toISOString().slice(0, 10);
  const url = `${SITE}/community/ask/?type=guide&trek=${encodeURIComponent(t.trek)}&trekked=${done.slice(0, 7)}`
    + `&utm_source=email&utm_medium=email&utm_campaign=trek_done`;

  const subject = `How was your ${trek} trek?`;
  const body = p(`Hi ${esc(name)},`) +
    p(`Your <strong>${esc(trek)}</strong> trek dates have passed, so I hope you’re back safe and the trek was everything you hoped for.`) +
    p(`Would you share how it went in our <strong>Community Guides</strong>? The trekkers planning the same route next are looking for exactly what you know now:`) +
    `<ul style="margin:0 0 20px;padding-left:20px;font-size:15px;line-height:1.6">` +
    [`Your route and how many days it took`, `Trail, weather and snow conditions`, `Teahouses, food and what you spent`, `Anything you’d do differently`]
      .map((x) => `<li style="margin:0 0 4px">${x}</li>`).join('') + `</ul>` +
    p(`It doesn’t need to be long or polished – honest and recent is what helps most. Your trek and month are already filled in.`) +
    `<div style="margin:0 0 22px">${button(url, 'Share my trek experience')}</div>` +
    p(`Thank you – and welcome back.<br>– Sameer, Trekking Partners Nepal`);
  const unsubUrl = `${SITE}/unsubscribe/?t=${test_to ? 'test' : prof?.unsub_token}`;
  const html = shell(body, `You get this once because you posted a ${esc(trek)} trek on Trekking Partners Nepal. Just reply if you have questions.<br><a href="${unsubUrl}" style="color:#55657d">Turn off these emails</a>`);

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: REPLY_TO, subject: (test_to ? '[TEST] ' : '') + subject, html,
      headers: { 'List-Unsubscribe': `<${unsubUrl}>, <mailto:${REPLY_TO}?subject=unsubscribe>` } }),
  });
  if (!res.ok) { console.error('Resend error', res.status, await res.text()); return new Response('send failed', { status: 502 }); }
  return new Response(JSON.stringify({ sent: 1, subject }), { headers: { 'Content-Type': 'application/json' } });
});
