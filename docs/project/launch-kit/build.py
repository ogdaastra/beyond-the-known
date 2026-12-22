"""Build the "Beyond the Known launch kit" page from the repository (D-041, D-056).

Prompts come word for word from docs/project/prompts/, progress from docs/project/features.json, and
the rest from status.json. Run it after changing any of them, then publish index.html to the artifact:

python3 docs/project/launch-kit/build.py  ->  writes docs/project/launch-kit/index.html
"""
import html, json, pathlib, re, sys

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[2] / 'tools/guards'))
import features

prompts = here.parent / 'prompts'
st = json.loads((here / 'status.json').read_text(encoding='utf-8'))
todo = features.load()
esc = html.escape
MILESTONES = {
    'M3': 'The first journey, with a story',
    'M4': 'A complete expedition in two regions',
    'M5': 'The whole planet and every vehicle',
    'M6': 'The whole mystery in a living world',
    'M7': 'Played by other people',
    'M8': 'Release',
}
PEOPLE = {'director': 'you', 'testers': 'first-time players', 'hardware': 'a real laptop'}


def prompt(name, language='text'):
    text = (prompts / name).read_text(encoding='utf-8')
    m = re.search(rf'```{language}\n(.*?)\n```', text, re.S)
    if not m:
        raise SystemExit(f'no {language} block in {name}')
    return m.group(1)


def copyable(target, label, text, hidden=True):
    pre = f'<pre id="{target}">{esc(text)}</pre>'
    shown = f'<details><summary>Show it</summary>{pre}</details>' if hidden else pre
    return (f'<div class="row"><button data-copy="{target}">{esc(label)}</button>'
            f'<span class="ok" aria-live="polite"></span></div>{shown}')


css = (here / 'style.css').read_text(encoding='utf-8')
stars = ''.join(
    f'<circle cx="{(137 * i + 0) % 600}" cy="{(251 * i + 251) % 600}" r="{[1.6, 2.2, 1.0][i % 3]}" opacity="{0.3 + 0.12 * (i % 5):.2f}"/>'
    for i in range(1, 71))
svg = f'''<svg viewBox="0 0 600 600" role="img" aria-label="A ringed alien planet with a small moon against a field of stars">
<defs><radialGradient id="pl" cx="38%" cy="35%" r="70%"><stop offset="0" stop-color="#6fe6ff"/><stop offset=".45" stop-color="#1f7fa8"/><stop offset="1" stop-color="#0a1a2e"/></radialGradient>
<radialGradient id="glow" r="50%"><stop offset="0" stop-color="#3fd6ff" stop-opacity=".35"/><stop offset="1" stop-color="#3fd6ff" stop-opacity="0"/></radialGradient></defs>
<g fill="#e8eefc">{stars}</g>
<circle cx="300" cy="300" r="250" fill="url(#glow)"/>
<path d="M60 330 A250 70 -14 0 1 540 270" fill="none" stroke="#ffd27a" stroke-width="10" opacity=".55"/>
<circle cx="300" cy="300" r="150" fill="url(#pl)"/>
<path d="M150 300 Q300 270 450 300" stroke="#0b0f17" stroke-opacity=".25" stroke-width="14" fill="none"/>
<path d="M165 350 Q300 330 435 352" stroke="#0b0f17" stroke-opacity=".2" stroke-width="9" fill="none"/>
<path d="M540 270 A250 70 -14 0 1 60 330" fill="none" stroke="#ffd27a" stroke-width="10"/>
<g class="orbit"><circle cx="520" cy="140" r="18" fill="#a9b6d3"/><circle cx="514" cy="134" r="5" fill="#8794b3"/></g>
</svg>'''

now = features.current(todo)
done = {m: sum(f['passes'] for f in todo if f['milestone'] == m) for m in MILESTONES}
size = {m: sum(f['milestone'] == m for f in todo) for m in MILESTONES}
stats = ''.join(f'<div><b>{esc(a)}</b><span>{esc(b)}</span></div>' for a, b in [
    (f'{sum(done.values())} of {len(todo)}', 'features seen working in the live game'),
    (now, MILESTONES[now].lower()),
])
ingame = ''.join(f'<li>{esc(x)}</li>' for x in st['inGame'])
yours = ''.join(f'<li><b>{esc(a)}.</b> {esc(b)}</li>' for a, b in st['yours'])
ms = ''.join(
    f'<div class="{"now" if m == now else ""}"><b>{m}</b><span>{esc(n)}</span><em>{done[m]} of {size[m]}{" · now" if m == now else ""}</em></div>'
    for m, n in MILESTONES.items())
upnext = ''.join(
    f'<li>{esc(f["player"])}.</li>'
    for f in todo if f['milestone'] == now and not f['passes'] and 'needs' not in f)
waiting = ''.join(
    f'<li><span class="st">Needs {PEOPLE[f["needs"]]}</span>{esc(f["player"])}.</li>'
    for f in todo if 'needs' in f and not f['passes'] and f['milestone'] <= now)
dec = ''.join(f'<tr><td>{esc(a)}</td><td>{esc(b)}</td><td>{esc(c)}</td></tr>' for a, b, c in st['decisions'])

page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Beyond the Known launch kit</title>
<meta name="claude:search" content="A control page for a one-developer game project: copyable session prompts, what is in the game now, milestone progress, what comes next, what only the creative director can do, and key decisions. Dark, space-themed page with a ringed planet illustration. Also a project dashboard or mission control sheet.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Sora:wght@600;700&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>{css}</style>
<script>new MutationObserver(()=>{{for(const c of document.querySelectorAll('.stack td:not([data-l])')){{let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}}}).observe(document,{{childList:true,subtree:true}})</script>
</head><body>
<header><div class="wrap hero">
<div><h1>Beyond the Known</h1>
<p>{st['hero']}</p>
<div class="stats">{stats}</div>
<p><a href="https://beyond-the-known-smoky.vercel.app">Play the live game</a></p></div>
{svg}</div></header>

<section class="band" id="prompts"><div class="wrap"><h2>Prompts</h2>
<p class="sub">Paste one into a new session on the repository, at medium effort. Run one session at a time. You can also just say what you want: your own words come before any plan.</p>
<div class="grid">
<article class="card"><h3>Build the game</h3><p>The everyday prompt, the same every time. The session finds the next features, builds them, merges them when green and checks them live.</p>{copyable('build', 'Copy build prompt', prompt('BUILD.md'))}
<details><summary>Optional: hold a long session to a goal</summary><p>Send the build prompt first, then this line. The session keeps going until it is true.</p>{copyable('goal', 'Copy goal line', prompt('BUILD.md', 'goal'), hidden=False)}</details></article>
<article class="card"><h3>After you have played</h3><p>Paste this, then write what you thought, as bluntly as you like. Each note is traced to its cause and fixed.</p>{copyable('playtest', 'Copy play-test prompt', prompt('PLAYTEST.md'))}</article>
<article class="card"><h3>Fresh eyes</h3><p>Every week or so, in a new session. It plays the live game as a stranger would and fixes the three things that hold it back most.</p>{copyable('fresh-eyes', 'Copy fresh-eyes prompt', prompt('FRESH_EYES.md'))}</article>
</div></div></section>

<section><div class="wrap two"><div><h2>In the game now</h2><p class="sub">As of {esc(st['asOf'])}.</p><ul class="acc">{ingame}</ul></div>
<div><h2>Only you can do this</h2><p class="sub">Nothing waits for you except these.</p><ul class="acc">{yours}</ul></div></div></section>

<section class="band" id="progress"><div class="wrap"><h2>Progress</h2>
<p class="sub">A feature counts only when it has been seen working in the live game. M0 to M2, the foundations, are built.</p>
<div class="ms">{ms}</div>
<div class="two"><div><h3>Next in {now}</h3><ul class="acc">{upnext}</ul></div>
<div><h3>Waiting for people</h3><ul class="acc">{waiting}</ul></div></div>
</div></section>

<section><div class="wrap"><h2>Decisions that shape the game</h2>
<p class="sub">To change one, say so in any session. The full list is in docs/project/DECISIONS.md.</p>
<table class="stack"><thead><tr><th>ID</th><th>Topic</th><th>Decision</th></tr></thead><tbody>{dec}</tbody></table></div></section>

<footer><div class="wrap">Built from the repository by docs/project/launch-kit/build.py. The prompts are copied word for word from docs/project/prompts/.</div></footer>
<script>{{
for(const b of document.querySelectorAll('button[data-copy]'))b.addEventListener('click',async()=>{{const s=b.nextElementSibling;try{{await navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent);s.textContent='Copied'}}catch(err){{s.textContent='Copy blocked: open "Show it" and select the text'}}setTimeout(()=>{{s.textContent=''}},4000)}});
}}</script></body></html>
'''
(here / 'index.html').write_text(page, encoding='utf-8')
print('wrote', here / 'index.html', len(page), 'characters')
