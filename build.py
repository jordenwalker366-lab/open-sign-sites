"""python3 build.py           -> demos/<site>.html  (one file each, marked as a demo, nothing is ever sent)
python3 build.py --live N  -> live/N/             (the real site for a paying customer, with the booking server; see GO-LIVE.md)"""
import base64, json, os, re, shutil, sys
from html import escape as h
R = os.path.dirname(os.path.abspath(__file__)); N = R + '/fonts/node_modules/'; K = R + '/kit/'
S = {k: v for f in ('sites.json', 'sites2.json') for k, v in json.load(open(f'{R}/{f}')).items()}; rd = lambda p: open(K + p).read()
fs = lambda n, *w: [(x, f'@fontsource/{n}/files/{n}-latin-{x}-normal.woff2') for x in w]
F = {'Zilla Slab': fs('zilla-slab', '700'), 'Marcellus': fs('marcellus', '400'), 'Barlow Condensed': fs('barlow-condensed', '700'), 'Barlow': fs('barlow', '400', '600'),
     'Work Sans': [('100 900', '@fontsource-variable/work-sans/files/work-sans-latin-wght-normal.woff2')], 'Figtree': [('300 900', '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2')]}
BASE = """*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;scroll-padding-top:44px}body{line-height:1.55;overflow-x:clip}img,svg{display:block;max-width:100%}a{color:inherit}h1,h2,h3{text-wrap:balance;line-height:1.04}p{text-wrap:pretty}:focus-visible{outline:3px solid currentColor;outline-offset:3px}[hidden]{display:none!important}
.w{width:min(1200px,100% - 40px);margin-inline:auto}.head{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:20px 0}.logo{font-size:27px;text-decoration:none;line-height:1.05}nav{display:flex;gap:26px;font-weight:600;font-size:17px}nav a{text-decoration:none}nav a:hover{text-decoration:underline;text-underline-offset:6px}
.btn{display:inline-block;background:var(--k-ac);color:var(--k-on);text-decoration:none;font-weight:700;padding:15px 26px;border-radius:var(--k-r);white-space:nowrap;transition:filter .15s}.btn:hover{filter:brightness(1.15)}.btn.o{background:none;color:inherit;box-shadow:inset 0 0 0 2px currentColor}.acts{display:flex;flex-wrap:wrap;gap:12px}
table{border-collapse:collapse;width:100%;font-size:20px}td{padding:13px 0;border-bottom:1px solid}td:last-child{text-align:right;white-space:nowrap;padding-left:12px;font-weight:700;font-variant-numeric:tabular-nums}
.demo{position:sticky;top:0;z-index:20;background:#000;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:9px 20px;text-align:center}.ph{background:#8886;width:100%}
.callbar{display:none}@media(max-width:820px){nav{display:none}.logo{font-size:23px}.head .btn{padding:12px 15px;font-size:16px}.callbar{display:flex;position:fixed;inset:auto 0 0;z-index:19}.callbar a{flex:1;text-align:center;padding:17px 8px;font-weight:700;text-decoration:none;font-size:17px}footer{padding-bottom:88px!important}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}html{scroll-behavior:auto}}"""
def nice(t): H, M = map(int, t.split(':')); return f"{H % 12 or 12}{f':{M:02d}' if M else ''} {'AM' if H < 12 else 'PM'}"
def parts(c):
    b, live = c['book'], c['live']; tel = '+1' + re.sub(r'\D', '', c['phone']); call = f'<a href="tel:{tel}"><b>{h(c["phone"])}</b></a>'
    inp = lambda k, name, l, t='text', x='': f'<div><label for="k-{k}">{h(l)}</label><input id="k-{k}" name="{name}" type="{t}" {x}></div>'
    hp = '<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>'
    dn = lambda t: '' if live else f'<p class="fine" style="margin-top:14px">Demo note: {t}</p>'
    rev = ''.join(f'<a href="{h(u)}" target="_blank" rel="noopener"><strong>{s}</strong><div><i class="stars" style="--p:{float(s) * 20:.0f}%" aria-hidden="true"></i><span>{h(w)}</span><small>{h(n)}</small></div></a>' for s, w, n, u in c['reviews'])
    D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']; rows = []
    for i in (1, 2, 3, 4, 5, 6, 0):
        v = c['hours'][str(i)]; t = f'{nice(v[0])} – {nice(v[1])}' if v else 'Closed'
        if rows and rows[-1][1] == t: rows[-1][0].append(D[i])
        else: rows.append([[D[i]], t])
    return dict(
        ROBOTS='' if live else '<meta name="robots" content="noindex,nofollow">',
        DEMO='' if live else f'<div class="demo" role="note">Demo made by Open Sign Sites for {h(c["name"], False)}. Not their official website.</div>',
        HOURS='<table>' + ''.join(f'<tr><td>{d[0] + (" to " + d[-1] if len(d) > 1 else "")}</td><td>{t}</td></tr>' for d, t in rows) + '</table>' + dn('hours come from public listings. We set them to whatever you tell us.'),
        REVIEWS='' if not rev else f'<section class="kit" id="reviews"><div class="w"><h2>What customers say</h2><div class="scores">{rev}</div><p style="margin-top:26px">Scores out of 5. Tap one to read the reviews.</p>' + dn('scores were checked in December 2026. Quotes from your own customers can go here too.') + '</div></section>',
        BOOK=f'<section class="kit" id="book"><div class="w k2"><div><h2>{h(b["title"])}</h2><p class="lead">{h(b["intro"])}</p><p class="lead">Rather talk? Call {call}.</p>' + dn(('these are sample times. ' if c.get('sampleHours') else '') + 'you choose the services, the times, and how many people you can take at once.') + f'</div><div><form id="kf" novalidate><fieldset><legend>{h(b["pick"])}</legend><div class="opts" id="ko"></div></fieldset><fieldset><legend>Day</legend><div class="days" id="kd"></div></fieldset><fieldset><legend>Time</legend><div class="opts" id="kt" aria-live="polite"></div></fieldset><div class="pair">{inp("name", "name", "Your name", x="autocomplete=name maxlength=80")}{inp("phone", "phone", "Phone", "tel", "autocomplete=tel maxlength=30")}{"".join(inp(k, k, l, t, "maxlength=120" if t == "text" else "min=1 inputmode=numeric") for k, l, t in b["extra"])}</div><div><label for="k-notes">Notes (optional)</label><textarea id="k-notes" name="notes" maxlength="600" placeholder="{h(b["notes"])}"></textarea></div>{hp}<p class="kerr" id="ke" role="alert"></p><button class="kgo">{h(b["button"])}</button><p class="fine">We only use your details to handle your {h(b["noun"])}.</p></form><div class="done" id="kdone" tabindex="-1" role="status" hidden></div></div></div></section>',
        HELP=f'<section class="kit" id="help"><div class="w k2"><div><h2>Questions?</h2><p class="lead">Call {call}, or send a message.</p><form id="kg" novalidate style="margin-top:26px;gap:16px">{inp("name2", "name", "Name", x="maxlength=80")}{inp("contact", "contact", "Phone or email", x="maxlength=120")}<div><label for="k-body">Message</label><textarea id="k-body" name="body" maxlength="1500"></textarea></div>{hp}<p class="kerr" id="kge" role="status"></p><button class="kgo">Send message</button></form></div><div>' + ''.join(f'<details{"" if i else " open"}><summary>{h(q)}</summary><p>{h(a)}</p></details>' for i, (q, a) in enumerate(c['faq'])) + dn('stock photos and sample answers. Yours go in their place.') + '</div></div></section>',
        OPEN='' if c.get('sampleHours') else '<p class="open" id="kopen" style="margin:0 0 14px"></p>',
        KIT='<script type="module">\n{ const c = ' + json.dumps({k: c[k] for k in ('name', 'tz', 'phone', 'hours', 'book', 'live')} | {'closed': c.get('closed', [])}).replace('<', '\\u003c') + ';\n' + rd('slots.js').replace('export ', '') + rd('widget.js') + '}</script>')
def page(n, live, out=None):
    c = {**S[n], 'live': live}; s = open(f'{R}/sites/{n}.html').read(); css = ''
    for fam in re.search(r'<!--fonts:(.*?)-->', s).group(1).split(','):
        for w, f in F[fam]: css += "@font-face{font-family:'%s';font-weight:%s;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2')}" % (fam, w, base64.b64encode(open(N + f, 'rb').read()).decode())
    s = s.replace('/*BASE*/', css + BASE + rd('widget.css')); missing = []; first = [1]
    def pic(m):
        k, alt, _ = m.group(1).split('|'); p = f'{R}/photos/{n}/{k}.jpg'
        if not os.path.exists(p): missing.append(k); return f'<div class="ph" style="min-height:240px"></div>' if k != 'hero' else ''
        if out: shutil.copy(p, f'{out}/{k}.jpg')
        src = k + '.jpg' if out else 'data:image/jpeg;base64,' + base64.b64encode(open(p, 'rb').read()).decode()
        lazy = '' if first[0] else ' loading="lazy"'; first[0] = 0
        return f'<img src="{src}" alt="{h(alt)}"{lazy}>'
    s = re.sub(r'\{\{(.*?)\}\}', pic, s)
    for k, v in parts(c).items(): s = s.replace(f'<!--{k}-->', v)
    if not live: s = s.replace('</title>', ' (demo)</title>\n<meta name="claude:search" content="' + h(c['about']) + '">', 1)
    return s, c, missing
if '--live' in sys.argv:
    n = sys.argv[-1]; o = f'{R}/live/{n}'; os.makedirs(o + '/public', exist_ok=True); s, c, miss = page(n, True, o + '/public')
    open(o + '/public/index.html', 'w').write(s); json.dump(c, open(o + '/site.json', 'w')); shutil.copy(o + '/site.json', o + '/public/site.json')
    for a, b in (('slots.js', 'slots.js'), ('slots.js', 'public/slots.js'), ('owner.html', 'public/owner.html'), ('schema.sql', 'schema.sql')): shutil.copy(K + a, f'{o}/{b}')
    shutil.copytree(K + 'functions', o + '/functions', dirs_exist_ok=True); print('live/' + n, '| missing photos:', miss, '| SAMPLE HOURS, get the real ones' if c.get('sampleHours') else '')
else:
    for n in S:
        s, _, miss = page(n, False); open(f'{R}/demos/{n}.html', 'w').write(s); print(n, len(s) // 1024, 'KB | missing photos:', miss)
