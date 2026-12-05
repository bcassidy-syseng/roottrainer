// Static checks on the shipped frontend: every category is fully dressed, and no inherited branding leaks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../src/questions.js';
import DEFS from '../src/achievements.json' with { type: 'json' };

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('every category has its own Prestige motif (no generic fallback) and a topic colour', () => {
  const motifs = app.slice(app.indexOf('const PRESTIGE_MOTIFS'), app.indexOf('const PRESTIGE_NEUTRAL'));
  for (const c of CATEGORIES) {
    assert.ok(motifs.includes('"' + c.id + '"'), 'Prestige motif for ' + c.id);
    assert.match(app, new RegExp("'" + c.id + "': \\['"), 'topic icon/colour for ' + c.id);
  }
});

test('no Nexus, Discord, Magic or Work Trivia wording reaches players', () => {
  const visible = [app, html.replace(/\/\*[\s\S]*?\*\//g, ''), ...DEFS.map(d => d.name + ' ' + d.description)].join('\n');
  for (const word of [/nexus/i, /discord/i, /work trivia/i, /grimoire/i, /\bmagic\b/i, /professional role/i]) assert.doesNotMatch(visible, word);
});


test('the header initials link directly to Account with an accessible name', () => {
  assert.ok(app.includes('<a class="acct" href="#/account" aria-label="Account"'));
  assert.ok(html.includes('.appbar .acct:focus-visible'));
  assert.ok(html.includes('.appbar .acct { width: 44px; height: 44px;'));
});
