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

test('no inherited Nexus, Discord, Magic or Work Trivia branding reaches players', () => {
  const visible = [app, html.replace(/\/\*[\s\S]*?\*\//g, ''), ...DEFS.map(d => d.name + ' ' + d.description)].join('\n');
  for (const word of [/nexus/i, /discord/i, /work trivia/i, /professional role/i]) assert.doesNotMatch(visible, word);
  // The original ban on Magic branding predates Weekly Encounters. Permit only the
  // three intentional, exact loot labels in app.js; preserve the word ban elsewhere.
  const approvedLootLabels = ['MAGIC ITEM ACQUIRED', 'Magic item collection', 'Defeat your first monster to earn a magic item.', 'Grimoire of Many Tasks', 'hydra-grimoire', 'Grimoire retry: choose another answer.', 'Heart, Grimoire and Staff'];
  let checkedApp = app;
  for (const label of approvedLootLabels) {
    assert.ok(app.includes(label), 'intentional encounter label: ' + label);
    checkedApp = checkedApp.replaceAll(label, '');
  }
  assert.doesNotMatch([checkedApp, html.replace(/\/\*[\s\S]*?\*\//g, ''), ...DEFS.map(d => d.name + ' ' + d.description)].join('\n'), /\bmagic\b|grimoire/i);
});


test('the header initials link directly to Account with an accessible name', () => {
  assert.ok(app.includes('<a class="acct" href="#/account" aria-label="Account"'));
  assert.ok(html.includes('.appbar .acct:focus-visible'));
  assert.ok(html.includes('.appbar .acct { width: 44px; height: 44px;'));
});


test('weekly leaderboard has a calendar and all leaderboard tabs have separate icon and label slots', () => {
  assert.ok(app.includes("['week', '📅', 'Week']"));
  assert.ok(app.includes('class="tabs board-tabs'));
  assert.ok(app.includes('class="board-tab-icon" aria-hidden="true"'));
  assert.ok(app.includes('class="board-tab-label"'));
  assert.ok(html.includes('grid-template-columns:repeat(5,minmax(0,1fr))'));
});
