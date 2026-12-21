"""Build the "Beyond the Known launch kit" page from the repository (D-041).

Prompts come word for word from docs/project/prompts/; round status comes from status.json.
Run: python3 docs/project/launch-kit/build.py  ->  writes docs/project/launch-kit/index.html
"""
import html, json, pathlib, re

here = pathlib.Path(__file__).resolve().parent
prompts = here.parent / 'prompts'
st = json.loads((here / 'status.json').read_text())
esc = html.escape


def prompt(name):
    text = (prompts / name).read_text()
    m = re.search(r'```text\n(.*?)\n```', text, re.S)
    if not m:
        raise SystemExit('no prompt block in ' + name)
    return m.group(1)


css = (here / 'style.css').read_text()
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

stats = ''.join(f'<div><b>{esc(a)}</b><span>{esc(b)}</span></div>' for a, b in st['stats'])
ingame = ''.join(f'<li>{esc(x)}</li>' for x in st['inGame'])
ms = ''.join(f'<div class="{c}"><b>{esc(i)}</b><span>{esc(n)}</span><em>{esc(s)}</em></div>' for i, n, s, c in st['milestones'])
acc = ''.join(f'<li><span class="st">{esc(a)}</span><b>{esc(b)}</b> {esc(c)}</li>' for a, b, c in st['acceptance'])
bars = ''.join(
    f'<div class="bar"><span>{esc(n)}</span><i style="--w:{round(100 * d / t) if t else 0}%"></i><b>{d}/{t}</b></div>'
    for n, d, t in st['bars'])
cards = ''
for n, effort, role, work, now in st['agents']:
    cards += f'''<article class="card"><p class="num">Agent {n} · effort: {effort}</p><h3>{esc(role)}</h3><p>{esc(work)}</p><p class="first"><b>Now:</b> {esc(now)}</p><div class="row"><button data-copy="a{n}">Copy prompt</button><span class="ok" aria-live="polite"></span></div><details><summary>Show prompt</summary><pre id="a{n}">{esc(prompt(f"AGENT_{n}.md"))}</pre></details></article>'''
dec = ''.join(f'<tr><td>{esc(a)}</td><td>{esc(b)}</td><td>{esc(c)}</td></tr>' for a, b, c in st['decisions'])

page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Beyond the Known launch kit</title>
<meta name="claude:search" content="A control page for a six-agent game development project: what is in the game now, milestone progress, a short routine for the creative director, copyable session prompts for six AI coding agents and a coordinator, and key decisions. Dark, space-themed page with a ringed planet illustration. Also a project dashboard or mission control sheet.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Sora:wght@600;700&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>{css}</style>
<script>new MutationObserver(()=>{{for(const c of document.querySelectorAll('.stack td:not([data-l])')){{let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}}}).observe(document,{{childList:true,subtree:true}})</script>
</head><body>
<header><div class="wrap hero">
<div><h1>Beyond the Known</h1>
<p>{st['hero']}</p>
<div class="stats">{stats}</div>
<p>{esc(st['next'])}</p></div>
{svg}</div></header>

<section><div class="wrap"><h2>What is in the game now</h2><p class="sub">Spoiler-free. Live site: beyond-the-known-smoky.vercel.app</p><ul class="acc">{ingame}</ul></div></section>

<section class="band"><div class="wrap"><h2>Your routine</h2><p class="sub">The same four steps, every round.</p><ol class="loop"><li><b>Start agent sessions</b><span>Paste an agent's prompt below into a new cloud session of its account. It is the same prompt every time: the agent picks up from its handoff file and the coordinator's priorities.</span></li><li><b>Ask the coordinator</b><span>When pull requests come in, open a coordinator conversation with the coordinator prompt, or say "check all progress" in an existing one. It reviews, merges and tells you which agents to start next.</span></li><li><b>Play-test the live site</b><span>Open beyond-the-known-smoky.vercel.app in Chrome, Edge or Firefox. Add ?debug for performance numbers and paste them to the coordinator.</span></li><li><b>Decide when asked</b><span>Only creative-direction questions come to you. Everything technical is decided by the coordinator.</span></li></ol></div></section>

<section id="progress"><div class="wrap"><h2>Progress</h2>
<p class="sub">As of {esc(st['asOf'])}. A milestone is complete when its acceptance test passes and you say so.</p>
<div class="ms">{ms}</div>
<div class="two"><div><h3>{esc(st['accTitle'])}</h3><ul class="acc">{acc}</ul></div>
<div><h3>Story-slice tasks merged per agent</h3><div class="bars">{bars}</div></div></div>
</div></section>

<section id="solo"><div class="wrap coord"><h2>One-shot prompt: one agent does it all</h2>
<p class="sub">Instead of the six agents below: paste this into one new session of any coding agent (Claude Code, Codex or similar) with the highest effort you can spare. It does every agent's work for the story slice and merges its own green pull requests (D-048). Do not run it alongside the six agent sessions. Agents review the images for their assignment individually using the <a href="https://github.com/ogdaastra/beyond-the-known/blob/main/docs/design/REFERENCES.md">reference guide</a>. These are game-design references, not visual targets. The old catalogue is optional.</p>
<div class="row"><button data-copy="solo-prompt">Copy one-shot prompt</button><span class="ok" aria-live="polite"></span></div>
<details><summary>Show prompt</summary><pre id="solo-prompt">{esc(prompt("SOLO.md"))}</pre></details></div></section>

<section class="band" id="agents"><div class="wrap"><h2>Agent prompts</h2>
<p class="sub">Generated word for word from docs/project/prompts/ in the repository, so they are always current. One per account; the same prompt works for every session. Set the reasoning effort shown on each card. Start them in the order shown.</p>
<div class="grid">{cards}</div></div></section>

<section id="coordinator"><div class="wrap coord"><h2>Coordinator prompt</h2>
<p class="sub">For your coordination conversation, in any session. It reviews and merges pull requests under your standing go-ahead, keeps the priorities current, checks the live site and protects you from spoilers. It writes no game code.</p>
<div class="row"><button data-copy="coord">Copy coordinator prompt</button><span class="ok" aria-live="polite"></span></div>
<details><summary>Show prompt</summary><pre id="coord">{esc(prompt("COORDINATOR.md"))}</pre></details></div></section>

<section class="band"><div class="wrap"><h2>Decisions that shape the game</h2>
<p class="sub">Recorded in docs/project/DECISIONS.md. To change one, tell the coordinator.</p>
<table class="stack"><thead><tr><th>ID</th><th>Topic</th><th>Decision</th></tr></thead><tbody>{dec}</tbody></table></div></section>

<footer><div class="wrap">This page is built from the repository by docs/project/launch-kit/build.py; the prompts are copied from docs/project/prompts/ word for word. Live site: beyond-the-known-smoky.vercel.app.</div></footer>
<script>{{
for(const b of document.querySelectorAll('button[data-copy]'))b.addEventListener('click',async()=>{{const s=b.nextElementSibling;try{{await navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent);s.textContent='Copied'}}catch(err){{s.textContent='Copy blocked: open "Show prompt" and select the text'}}setTimeout(()=>{{s.textContent=''}},4000)}});
}}</script></body></html>
'''
(here / 'index.html').write_text(page)
print('wrote', here / 'index.html', len(page), 'bytes')
