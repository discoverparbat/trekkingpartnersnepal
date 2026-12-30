// Runs before every request on Cloudflare Pages.
// Sends http:// and www. visits to the one real address, https://trekkingpartnersnepal.com,
// with a permanent (301) redirect, so Google only sees and ranks one version of each page.
// Normal requests pass straight through.
//
// It also puts the open partner posts into the homepage, Find partners, region and trek pages
// (src/lib/ssrPosts.ts) and drops fixed departures that have already left, so Google and slow
// phones get the real content straight away instead of empty boxes.
import { postTarget, loadPosts, card } from '../src/lib/ssrPosts';
import { nepalToday } from '../src/lib/postIndex';

const HOST = 'trekkingpartnersnepal.com';

export async function onRequest(context: any) {
  const url = new URL(context.request.url);
  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname.endsWith('.pages.dev');
  if (!isLocal && (url.hostname !== HOST || url.protocol === 'http:')) {
    url.protocol = 'https:';
    url.hostname = HOST;
    url.port = '';
    return Response.redirect(url.toString(), 301);
  }

  const target = context.request.method === 'GET' ? postTarget(url) : null;
  if (!target) return context.next();

  // Ask for the full page: a "not modified" answer has no page to add posts to
  const headers = new Headers(context.request.headers);
  headers.delete('If-None-Match');
  headers.delete('If-Modified-Since');
  const [page, posts] = await Promise.all([
    context.next(new Request(context.request, { headers })) as Promise<Response>,
    loadPosts(context.env, target).catch((e) => { console.warn('Partner posts:', e?.message); return []; }),
  ]);
  if (page.status !== 200 || !(page.headers.get('content-type') || '').includes('text/html')) return page;

  const day = nepalToday();
  let rw = new HTMLRewriter().on('article[data-start]', {
    element(el: any) { if (el.getAttribute('data-start') < day) el.remove(); },
  });
  if (posts.length) {
    const html = posts.map(card).join('');
    rw = rw.on(target.selector, { element(el: any) { el.setInnerContent(html, { html: true }); } });
    if (target.count) {
      const text = `${posts.length} ${posts.length === 1 ? 'trekker' : 'trekkers'} looking for partners`;
      rw = rw.on('#f-count', { element(el: any) { el.setInnerContent(text); } });
    }
  }
  const out = rw.transform(page);
  // The page now changes with the posts, so the original file's version tag no longer applies
  const outHeaders = new Headers(out.headers);
  outHeaders.delete('ETag');
  outHeaders.delete('Last-Modified');
  return new Response(out.body, { status: out.status, headers: outHeaders });
}
