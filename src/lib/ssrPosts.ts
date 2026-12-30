// Puts the open partner posts into the page itself (used by functions/_middleware.ts).
//
// The posts used to load only in the browser, so Google's first read of the homepage, Find partners
// and the trek pages saw empty boxes. This adds simple cards on Cloudflare before the page is sent.
// The browser then swaps them for the full live cards (src/lib/posts.ts), exactly as before.
//
// Privacy: these cards never include a member's name, age, gender, nationality or photo, and any
// sentence with contact details is left out.
// Safety: if Supabase is slow or down, the normal page is sent unchanged.
import { getTrek } from '../data/treks';
import { getRegion } from '../data/regions';
import { nepalToday } from './postIndex';

// Same public (publishable) key the website already uses in src/lib/supabase.ts
const SUPABASE_URL = 'https://waorryrsgdfvhujreuvq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xZ4nFS-OrOyHDu8kkzJVYg_0y4I4ogh';
const TIMEOUT_MS = 2000;

interface Row {
  id: string; region: string; trek: string; start_date: string; end_date: string | null;
  flexible: boolean; group_size?: number | null; pace?: string | null;
  created_at: string; description?: string; summary?: string; fb_url?: string;
}
export interface PostTarget { selector: string; trek?: string; region?: string; limit?: number; count?: boolean }

/** Which list a page shows, or null when the page has no partner posts */
export function postTarget(url: URL): PostTarget | null {
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length === 0) return { selector: '#latest-posts', limit: 4 };
  if (parts.length === 1 && parts[0] === 'find-partners') {
    // a filtered link shows only matching posts, which the browser works out
    if (['region', 'month', 'length'].some((k) => url.searchParams.get(k))) return null;
    return { selector: '#posts', count: true };
  }
  if (!getRegion(parts[0])) return null;
  const selector = '.trek-posts [data-grid]';
  if (parts.length === 1) return { selector, region: parts[0] };
  if (parts.length === 2 && getTrek(parts[1])) return { selector, trek: parts[1] };
  return null;
}

async function rows(base: string, path: string): Promise<Row[]> {
  const res = await fetch(`${base}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cf: { cacheTtlByStatus: { '200-299': 120, '400-599': 0 } },
  } as RequestInit);
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

/** Same posts, in the same order, as the browser shows */
export async function loadPosts(env: any, t: PostTarget): Promise<Row[]> {
  const base = env?.SUPABASE_URL || SUPABASE_URL;   // env override only used for local testing
  const day = nepalToday();
  const where = `status=eq.open&or=(end_date.gte.${day},and(end_date.is.null,start_date.gte.${day}))`
    + (t.trek ? `&trek=eq.${t.trek}` : '') + (t.region ? `&region=eq.${t.region}` : '')
    + (t.limit ? `&order=created_at.desc&limit=${t.limit}` : '&order=start_date.asc');
  const cols = 'id,region,trek,start_date,end_date,flexible,created_at';
  const [trips, group] = await Promise.all([
    rows(base, `trips?select=${cols},group_size,pace,description&${where}`),
    rows(base, `group_posts?select=${cols},summary,fb_url&${where}`).catch(() => [] as Row[]),
  ]);
  if (t.limit) return [...trips, ...group].slice(0, t.limit);
  if (t.count) return [...trips, ...group].sort((a, b) => a.start_date.localeCompare(b.start_date));
  return [...trips, ...group];
}

// ── Building the cards ──────────────────────────────────────
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const CONTACT = /[\w.+-]+@[\w-]+\.\w+|(?:^|\s)@[\w.]{3,}|https?:\/\/|www\.|\d[\d ()+-]{6,}\d|\b(?:whats?app|insta(?:gram)?|telegram|signal|snapchat|wechat|messenger|facebook|ig|fb)\b/i;

/** The post text without sentences that hold contact details, cut to a card-sized length */
export function safeText(text: string, max = 260) {
  const clean = text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim() && !CONTACT.test(s)).join(' ').replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + '…' : clean;
}

const fmt = (d: string, o: Intl.DateTimeFormatOptions) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });

export function dates(start: string, end: string | null) {
  if (!end || end === start) return fmt(start, { day: 'numeric', month: 'short', year: 'numeric' });
  const last = fmt(end, { day: 'numeric', month: 'short', year: 'numeric' });
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${fmt(start, { day: 'numeric' })}–${last}`
    : `${fmt(start, { day: 'numeric', month: 'short' })} – ${last}`;
}

export function card(p: Row) {
  const group = !!p.fb_url;
  const trek = esc(getTrek(p.trek)?.name ?? p.trek);
  const region = esc(getRegion(p.region)?.name ?? '');
  if (group && !/^https:\/\//.test(p.fb_url!)) return '';
  const link = group
    ? `href="${esc(p.fb_url!)}" target="_blank" rel="noopener nofollow"`
    : `href="/post/?id=${encodeURIComponent(p.id)}"`;
  const tags = (p.group_size ? `<span class="badge">Group of ${Number(p.group_size)}</span>` : '')
    + (p.pace ? `<span class="badge">${esc(p.pace[0].toUpperCase() + p.pace.slice(1))} pace</span>` : '');
  return `<a class="post${group ? ' post-group' : ''}" data-ssr ${link}>`
    + `<div class="post-who"><span class="avatar avatar-initial" style="width:40px;height:40px" aria-hidden="true">T</span><div>`
    + `<div class="post-name">${group ? 'From our Facebook group' : 'Trekker'}</div><div class="post-sub">Looking for a trekking partner</div></div></div>`
    + `<div><div class="post-region">${region}</div><div class="post-trek">${trek}</div></div>`
    + `<span class="post-dates">🗓 ${dates(p.start_date, p.end_date)}${p.flexible ? ' · flexible' : ''}</span>`
    + `<p class="post-text">${esc(safeText(p.summary ?? p.description ?? ''))}</p>`
    + `<div class="post-tags">${tags}</div>`
    + `<div class="post-foot"><div class="post-foot-meta"><span class="post-ago">Posted ${fmt(p.created_at.slice(0, 10), { day: 'numeric', month: 'short' })}</span></div>`
    + `<span class="post-reply-btn">${group ? 'Reply on Facebook' : 'See post'}</span></div></a>`;
}
