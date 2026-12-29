// node tools/test-server.mjs <site>   tests the real booking server on this computer, with a throwaway database
import { spawn, execFileSync } from 'child_process'; import { rmSync, readFileSync, writeFileSync } from 'fs'; import { slotsFor, addDays, nowIn } from '../kit/slots.js';
const PORT = process.argv[3] || '8799', site = process.argv[2], dir = new URL('../live/' + site, import.meta.url).pathname, c = JSON.parse(readFileSync(dir + '/site.json')), W = new URL('./node_modules/.bin/wrangler', import.meta.url).pathname;
writeFileSync(dir + '/wrangler.test.json', JSON.stringify({ name: 't', compatibility_date: '2026-01-01', d1_databases: [{ binding: 'DB', database_name: 'DB', database_id: 'DB' }] }));
rmSync(dir + '/.wrangler', { recursive: true, force: true });
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_API_TOKEN: '' }, KEY = 'test-password-123', U = 'http://127.0.0.1:' + PORT;
const srv = spawn(W, ['pages', 'dev', 'public', '--port', PORT, '--d1', 'DB', '--compatibility-date', '2026-01-01', '-b', 'OWNER_KEY=' + KEY], { cwd: dir, env, detached: true }); let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : x); if (!v) bad++; };
const post = (p, b, h = {}) => fetch(U + '/api/' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) }).then(async r => ({ s: r.status, ...await r.json() }));
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(U + '/')).ok) break; } catch { } await new Promise(r => setTimeout(r, 500)); }
  execFileSync(W, ['d1', 'execute', 'DB', '--local', '--file', 'schema.sql', '--config', dir + '/wrangler.test.json'], { cwd: dir, env, stdio: 'pipe' });
  let d = nowIn(c.tz).date; for (let i = 3; slotsFor(c, d).length < 3 || i < 4; i++) d = addDays(nowIn(c.tz).date, i);
  const shut = Array.from({ length: 7 }, (_, i) => addDays(d, i)).find(x => !c.hours[new Date(x + 'T12:00Z').getUTCDay()]);
  const slots = async x => (await (await fetch(U + '/api/slots?date=' + x)).json()).slots, all = await slots(d), t = all[0];
  const B = { name: 'Sam <b>Test</b>', phone: '555-010-0100', date: d, time: t, option: c.book.options[0], notes: 'hi' };
  ok('open day has times', all.length > 0, JSON.stringify(all)); if (shut) ok('closed day has none', !(await slots(shut)).length); ok('past day has none', !(await slots('2020-01-06')).length);
  const rs = await Promise.all(Array.from({ length: c.book.capacity + 3 }, (_, i) => post('book', { ...B, phone: '555-010-01' + (10 + i) })));
  ok(`${c.book.capacity + 3} people at once, only ${c.book.capacity} get the time`, rs.filter(r => r.ok).length === c.book.capacity && rs.filter(r => r.s === 409).length === 3, JSON.stringify(rs));
  ok('full time disappears', !(await slots(d)).includes(t)); ok('made-up time refused', (await post('book', { ...B, time: '03:17' })).s === 400); ok('missing phone refused', (await post('book', { ...B, phone: '' })).s === 400); ok('unknown service refused', (await post('book', { ...B, option: 'x' })).s === 400);
  ok('broken request handled', (await post('book', '{oops')).s === 400); ok('empty message refused', (await post('message', { name: 'a' })).s === 400); ok('message saved', (await post('message', { name: 'Ann', contact: 'ann@example.com', body: 'Open today?' })).ok);
  ok('owner page needs the password', (await fetch(U + '/api/owner')).status === 401 && (await post('owner', {}, { authorization: 'Bearer nope' })).s === 401);
  const A = { authorization: 'Bearer ' + KEY }, o = await (await fetch(U + '/api/owner', { headers: A })).json(); ok('owner sees bookings and message', o.bookings.length === c.book.capacity && o.messages[0].name === 'Ann', JSON.stringify(o).slice(0, 200));
  await post('owner', { kind: 'bookings', id: o.bookings[0].id, status: 'cancelled' }, A); ok('cancelling opens the time again', (await slots(d)).includes(t)); ok('someone else can take it', (await post('book', { ...B, phone: '555-010-0155' })).ok);
  ok('undoing the cancel cannot double-book', (await post('owner', { kind: 'bookings', id: o.bookings[0].id, status: 'new' }, A)).s === 409);
  let d2 = addDays(d, 1); while (!slotsFor(c, d2).length) d2 = addDays(d2, 1); const more = slotsFor(c, d2);
  await post('book', { ...B, time: all[1] }); await post('book', { ...B, time: all[2] }); let last; for (const x of all.slice(1)) last = await post('book', { ...B, time: x, phone: '555 010 0100' }); for (const x of more) last = await post('book', { ...B, date: d2, time: x }); ok('one phone cannot fill the calendar', [429, 409].includes(last.s), JSON.stringify(last));
  ok('website and owner page load', (await fetch(U + '/')).ok && (await fetch(U + '/owner')).ok);
} catch (e) { ok('ran', false, e.message + '\n' + (e.stderr || '') + log.slice(-900)); } finally { try { process.kill(-srv.pid); } catch { } }
console.log(bad ? bad + ' problems' : 'All good'); process.exit(bad ? 1 : 0);
