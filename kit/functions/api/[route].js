import { slotsFor, nice, niceDay } from '../../slots.js';
import c from '../../site.json';
const out = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
const cut = (v, n) => String(v ?? '').trim().slice(0, n);
const digits = p => p.replace(/\D/g, '');
async function same(a, b) { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); const [x, y] = [await h(a), await h(b)]; let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; }
async function tell(env, subject, text) { // optional email to the owner
  if (!env.RESEND_KEY || !env.OWNER_EMAIL || !env.FROM_EMAIL) return;
  try { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: env.FROM_EMAIL, to: env.OWNER_EMAIL, subject, text }) }); if (!r.ok) console.log('owner email failed', r.status); } catch (e) { console.log('owner email failed', e.message); }
}
export async function onRequest({ request, env, params, waitUntil }) {
  const db = env.DB, url = new URL(request.url), post = request.method === 'POST', route = params.route;
  let b = {};
  if (post) { if (+request.headers.get('content-length') > 8000) return out({ error: 'Too long.' }, 413); try { b = await request.json(); } catch { return out({ error: 'Bad request.' }, 400); } if (!b || typeof b !== 'object') return out({ error: 'Bad request.' }, 400); }
  if (route === 'slots' && !post) {
    const date = url.searchParams.get('date') || '', all = slotsFor(c, date);
    const { results } = await db.prepare("SELECT time, COUNT(*) n FROM bookings WHERE date=? AND status!='cancelled' GROUP BY time").bind(date).all();
    const full = new Set(results.filter(r => r.n >= c.book.capacity).map(r => r.time));
    return out({ slots: all.filter(t => !full.has(t)) });
  }
  if (route === 'book' && post) {
    if (b.website) return out({ ok: true }); // hidden field only bots fill in
    const name = cut(b.name, 80), phone = cut(b.phone, 30), date = cut(b.date, 10), time = cut(b.time, 5), option = cut(b.option, 60), notes = cut(b.notes, 600);
    const extra = c.book.extra.map(([k, l]) => l + ' ' + cut(b[k], 120)).join('\n');
    if (!name || digits(phone).length < 10) return out({ error: 'Please add your name and a phone number with area code.' }, 400);
    if (!c.book.options.includes(option)) return out({ error: 'Please choose an option.' }, 400);
    if (!slotsFor(c, date).includes(time)) return out({ error: 'That time isn\'t available. Please pick another.' }, 400);
    const open = await db.prepare("SELECT COUNT(*) n FROM bookings WHERE status='new' AND phone=? AND created > datetime('now','-1 day')").bind(digits(phone)).first('n');
    const busy = await db.prepare("SELECT COUNT(*) n FROM bookings WHERE created > datetime('now','-1 hour')").first('n');
    if (open >= 3 || busy >= 40) return out({ error: `Please call us at ${c.phone} to book.` }, 429);
    for (let seat = 0; seat < c.book.capacity; seat++) {
      const r = await db.prepare('INSERT INTO bookings (date,time,seat,option,name,phone,extra,notes) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').bind(date, time, seat, option, name, digits(phone), extra, notes).run();
      if (r.meta.changes) { waitUntil(tell(env, `New ${c.book.noun}: ${name}`, `${option}\n${niceDay(date)} at ${nice(time)}\n${name}, ${phone}\n${extra}\n${notes}`)); return out({ ok: true }); }
    }
    return out({ error: 'Someone just took that time. Please pick another.' }, 409);
  }
  if (route === 'message' && post) {
    if (b.website) return out({ ok: true });
    const name = cut(b.name, 80), contact = cut(b.contact, 120), body = cut(b.body, 1500);
    if (!name || !contact || !body) return out({ error: 'Please fill in all three boxes.' }, 400);
    if (await db.prepare("SELECT COUNT(*) n FROM messages WHERE created > datetime('now','-1 hour')").first('n') >= 40) return out({ error: `Please call us at ${c.phone}.` }, 429);
    await db.prepare('INSERT INTO messages (name,contact,body) VALUES (?,?,?)').bind(name, contact, body).run();
    waitUntil(tell(env, `Website message from ${name}`, `${body}\n\nReply to: ${contact}`));
    return out({ ok: true });
  }
  if (route === 'owner') {
    const key = (request.headers.get('authorization') || '').replace('Bearer ', '');
    if (!env.OWNER_KEY || env.OWNER_KEY.length < 12 || !await same(key, env.OWNER_KEY)) return out({ error: 'Wrong password.' }, 401);
    if (post) {
      if (!['bookings', 'messages'].includes(b.kind) || !['new', 'done', 'cancelled'].includes(b.status)) return out({ error: 'Bad request.' }, 400);
      try { await db.prepare(`UPDATE ${b.kind} SET status=? WHERE id=?`).bind(b.status, +b.id).run(); } catch { return out({ error: 'That time was booked by someone else.' }, 409); }
    }
    const [x, y] = await db.batch([db.prepare("SELECT * FROM bookings WHERE date >= date('now','-2 day') ORDER BY date, time LIMIT 300"), db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 100')]);
    return out({ bookings: x.results, messages: y.results });
  }
  return out({ error: 'Not found.' }, 404);
}
