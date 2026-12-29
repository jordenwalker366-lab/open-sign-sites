const LIVE = c.live, $ = i => document.getElementById(i), mk = (t, x, k) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (k) e.className = k; return e; };
const mem = []; // demo bookings live only on this page
const api = async (path, body) => {
  if (LIVE) { try { const r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); return await r.json(); } catch { return { error: 'No connection. Please try again or call ' + c.phone + '.' }; } }
  if (path.startsWith('slots')) { const d = path.split('=')[1]; return { slots: slotsFor(c, d).filter(t => mem.filter(m => m.date === d && m.time === t).length < c.book.capacity) }; }
  mem.unshift(body); return { ok: true };
};
{
  const f = $('kf'), days = $('kd'), times = $('kt'), err = $('ke'), pick = {};
  const press = (box, b) => [...box.children].forEach(x => x.setAttribute('aria-pressed', x === b));
  for (const o of c.book.options) { const b = mk('button', o); b.type = 'button'; b.setAttribute('aria-pressed', false); b.onclick = () => { pick.option = o; press($('ko'), b); }; $('ko').append(b); }
  const drawDays = () => { days.replaceChildren(); const now = nowIn(c.tz); for (let i = 0; i <= c.book.days; i++) { const d = addDays(now.date, i), D = new Date(d + 'T12:00:00Z'), g = o => D.toLocaleDateString('en-US', { timeZone: 'UTC', ...o }), b = mk('button'); b.type = 'button'; b.append(mk('small', g({ weekday: 'short' })), mk('b', D.getUTCDate()), mk('small', g({ month: 'short' }))); b.setAttribute('aria-label', niceDay(d)); b.setAttribute('aria-pressed', false); b.disabled = !slotsFor(c, d).length; b.onclick = () => { pick.date = d; press(days, b); showTimes(); }; days.append(b); } };
  async function showTimes() {
    const d = pick.date; pick.time = null; times.replaceChildren(mk('p', 'Checking times...')); const r = await api('slots?date=' + d); if (d !== pick.date) return;
    times.replaceChildren(...(r.error ? [mk('p', r.error)] : r.slots.length ? r.slots.map(t => { const b = mk('button', nice(t)); b.type = 'button'; b.setAttribute('aria-pressed', false); b.onclick = () => { pick.time = t; press(times, b); }; return b; }) : [mk('p', 'That day is full. Please pick another.')]));
  }
  drawDays(); times.append(mk('p', 'Pick a day to see open times.'));
  f.onsubmit = async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(f)), miss = !pick.option ? 'Please choose: ' + c.book.pick : !pick.date ? 'Please pick a day.' : !pick.time ? 'Please pick a time.' : !v.name.trim() ? 'Please add your name.' : v.phone.replace(/\D/g, '').length < 10 ? 'Please add a phone number with area code.' : '';
    err.textContent = miss; if (miss) return;
    const go = f.querySelector('.kgo'); go.disabled = true; const body = { ...v, ...pick }, r = await api('book', body); go.disabled = false;
    if (r.error) { err.textContent = r.error; if (pick.date) showTimes(); return; }
    const s = pick.date.replaceAll('-', ''), end = clock(mins(pick.time) + c.book.step), done = $('kdone');
    const cal = mk('a', 'Add it to Google Calendar'); cal.href = 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: pick.option + ', ' + c.name, dates: `${s}T${pick.time.replace(':', '')}00/${s}T${end.replace(':', '')}00`, ctz: c.tz, details: 'Questions? Call ' + c.phone });
    const again = mk('button', 'Book another', 'kgo'); again.type = 'button'; again.onclick = () => { done.hidden = true; f.hidden = false; f.reset(); pick.option = pick.time = pick.date = null; press($('ko')); drawDays(); times.replaceChildren(mk('p', 'Pick a day to see open times.')); };
    const p = mk('p'); p.append(cal);
    done.replaceChildren(mk('h3', LIVE ? 'You\'re on the list, ' + v.name.trim().split(' ')[0] + '.' : 'That\'s how booking works, ' + v.name.trim().split(' ')[0] + '.'), mk('p', `${pick.option}, ${niceDay(pick.date)} at ${nice(pick.time)}.`), mk('p', LIVE ? `Need to change it? Call ${c.phone}.` : 'This is a demo, so nothing was really booked and no one was contacted.'), p, again);
    if (!LIVE) { const o = mk('div', null, 'ownerv'); o.append(mk('h4', 'What the owner would see')); for (const m of mem.filter(m => m.date)) o.append(mk('div', `${niceDay(m.date)} at ${nice(m.time)}: ${m.option}\n${m.name}, ${m.phone}` + c.book.extra.map(([k, l]) => m[k] ? '\n' + l + ' ' + m[k] : '').join('') + (m.notes ? '\n' + m.notes : ''))); done.append(o); }
    f.hidden = true; done.hidden = false; done.focus(); done.scrollIntoView({ block: 'center' });
  };
  const g = $('kg'); g.onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(g)), b = g.querySelector('.kgo'); if (!v.name.trim() || !v.contact.trim() || !v.body.trim()) { $('kge').textContent = 'Please fill in all three boxes.'; return; } b.disabled = true; const r = await api('message', v); b.disabled = false; $('kge').textContent = r.error || (LIVE ? 'Got it. We\'ll get back to you.' : 'This is a demo, so nothing was sent. On your real site, this lands on your owner page.'); if (!r.error) g.reset(); };
  const o = $('kopen'), tick = () => { const n = nowIn(c.tz), at = d => c.hours[weekday(d)], h = at(n.date), on = h && n.min >= mins(h[0]) && n.min < mins(h[1]); let s; if (on) s = 'Open now until ' + nice(h[1]); else for (let i = 0; i < 8; i++) { const d = addDays(n.date, i), k = at(d); if (k && (i || n.min < mins(k[0]))) { s = 'Closed now. Opens ' + (i ? i == 1 ? 'tomorrow' : niceDay(d).split(',')[0] : 'today') + ' at ' + nice(k[0]); break; } } o.textContent = s; o.classList.toggle('y', !!on); };
  if (o) { tick(); setInterval(tick, 60000); }
}
