// Shared by the page and the server, so both always agree on which times are real.
export const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
export const clock = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const nowIn = (tz, d = new Date()) => { const s = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'short' }).format(d); return { date: s.slice(0, 10), min: mins(s.slice(11, 16)) }; };
export const addDays = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();
export function slotsFor(c, date, now = nowIn(c.tz)) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return [];
  const h = c.hours[weekday(date)], away = Math.round((Date.parse(date) - Date.parse(now.date)) / 864e5);
  if (!h || c.closed?.includes(date) || !(away >= 0 && away <= c.book.days)) return [];
  const out = [];
  for (let m = mins(h[0]); m + c.book.step <= mins(h[1]); m += c.book.step) if (away * 1440 + m - now.min >= c.book.lead * 60) out.push(clock(m));
  return out;
}
export const nice = t => { const m = mins(t), h = m / 60 | 0; return (h % 12 || 12) + (m % 60 ? ':' + String(m % 60).padStart(2, '0') : '') + (h < 12 ? ' AM' : ' PM'); };
export const niceDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
