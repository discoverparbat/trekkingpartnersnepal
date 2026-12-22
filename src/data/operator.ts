// The trekking company that runs the fixed departures.
export const operator = {
  name: 'Discover Parbat',
  site: 'https://discoverparbat.com',
  contact: 'https://discoverparbat.com/contact',
  facebook: 'https://www.facebook.com/discoverparbat',
  maps: 'https://maps.app.goo.gl/CErRrnZdjmhBcgDx8',
};

/**
 * Contact page link that prefills Discover Parbat's enquiry form with the chosen departure.
 * Fully booked departures ask about the next date instead. discoverparbat.com/contact reads
 * these parameters, so change both sites together.
 */
export function bookingUrl(d: { trek: string; start: string; days: number; seatsLeft: number }): string {
  const q = new URLSearchParams({ trek: d.trek });
  if (d.seatsLeft > 0) { q.set('start', d.start); q.set('days', String(d.days)); }
  else q.set('next', '1');
  return `${operator.contact}?${q}`;
}
