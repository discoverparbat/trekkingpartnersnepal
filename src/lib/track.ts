// Google Analytics events for the actions that matter on TPN (added 19 Nov 2026).
// Mark post_trek, message_reply, post_guide and ask_question as key events in GA4 (Admin → Events).
//   post_trek      a member publishes a partner post
//   send_message   a member sends a private message in a chat they started
//   message_reply  a member answers a chat someone else started (the match actually working)
//   reply_post     a member replies publicly under a partner post
//   post_guide     a member publishes a Community Guide (added 20 Dec 2026)
//   ask_question   a member asks a Community question (added 20 Dec 2026)
export function track(name: string, params: Record<string, unknown> = {}) {
  try { (window as any).gtag?.('event', name, params); } catch { /* analytics must never break the page */ }
}
