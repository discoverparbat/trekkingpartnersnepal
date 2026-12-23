// Turns full http(s) addresses in member text into links. Everything else stays plain text
// (built as DOM nodes, never as HTML, so messages can't inject markup).
export type Part = { text: string; href?: string };

export function splitLinks(text: string): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    let url = m[0].replace(/[.,!?;:'’”»*]+$/, '');
    // Drop a closing bracket that belongs to the sentence, e.g. "(see https://example.com)"
    while (/[)\]]$/.test(url)) {
      const close = url.slice(-1), open = close === ')' ? '(' : '[';
      if (url.split(open).length >= url.split(close).length) break;
      url = url.slice(0, -1).replace(/[.,!?;:'’”»*]+$/, '');
    }
    let href: string;
    try { href = new URL(url).href; } catch { continue; }
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: url, href });
    at = m.index + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

export function linkify(text: string): Node[] {
  return splitLinks(text).map((p) => {
    if (!p.href) return document.createTextNode(p.text);
    const a = document.createElement('a');
    a.href = p.href;
    a.textContent = p.text;
    a.target = '_blank';
    a.rel = 'noopener nofollow ugc';
    return a;
  });
}
