import {readFileSync} from 'node:fs';
// Synthetic, fixed API responses for browser rendering only. Never uses real accounts,
// production credentials, network data or persisted Worker state.
const topics = [
  ['mixed', 'Mixed'], ['linux-cli', 'Linux Command Line'], ['itil', 'ITIL'],
  ['linux-admin', 'Linux Administration'], ['ansible-core', 'Ansible Fundamentals'],
  ['ansible-playbooks', 'Ansible Playbooks & Roles'], ['networking-dns', 'Networking & DNS'],
  ['incident-response', 'Incident Response'], ['spot-the-bug', 'Spot the Bug'],
  ['ssh-troubleshooting', 'SSH Troubleshooting', true], ['log-collection', 'Log Collection & Analysis', true],
  ['boot-recovery', 'Boot & Recovery', true], ['network-troubleshooting', 'Network Troubleshooting', true]
];
const day = '2026-12-05';
export const otherPlayer = 'Synthetic Colleague';
export function teamResponses(mode, { available = true } = {}) {
  // Every caller gets independent data, including nested tiers and feature flags.
  const categories = topics.map(([id, name, troubleshooting]) => ({
    id, name, troubleshooting: !!troubleshooting, count: id === 'mixed' ? 600 : 50,
    tiers: { foundational: 20, intermediate: 20, advanced: 10 }
  }));
  const features = Object.fromEntries(['quiz','practice','lessons','reference','daily','duels'].map(id => [id, true]));
  const account = { ok: true, id: 'fixture-player', name: 'Sample Engineer', team: 'fixture-team', features, competitionMode: mode };
  const me = {
    rounds: 3, answered: 30, right: 24, points: 3450, best: { 'linux-cli': { score: 1200, right: 8 } },
    open: null, missed: 4, daily: { today: day, ready: true, played: true, done: true, score: 1200, right: 8, streak: 2, bestStreak: 2 },
    duels: { yourTurn: 0, waiting: 0, record: { w: 0, l: 0, t: 0 } },
    coverage: { 'linux-cli': { of: 50, seen: 20, right: 16, first: 12 } },
    prestige: { total: 0, categories: { 'linux-cli': { rank: 0, seen: 20, right: 16, of: 50, ready: false } } }
  };
  if (mode === 'competitive') Object.assign(me.daily, { rank: 2, of: 2 });
  const rows = [
    { rank: 1, name: mode === 'friendly' ? 'Anonymous' : otherPlayer, you: false, score: 1300, right: 9, n: 10, done: true },
    { rank: 2, name: mode === 'friendly' ? 'You' : account.name, you: true, score: 1200, right: 8, n: 10, done: true }
  ];
  // Model the public response contracts, not the policy implementation itself:
  // real authorization and projections remain covered by test/competition.test.js.
  if (mode === 'friendly' && available) for (let i=0;i<3;i++) rows.push({ rank:3+i,name:'Anonymous',you:false,score:1100-i*100,right:7-i,n:10,done:true });
  const visibleRows = mode === 'friendly' && !available ? [] : rows;
  const boards = mode === 'collaborative' ? { competitionMode: mode } : {
    competitionMode: mode, today: day, yesterday: '2026-12-04', weeklyStart: '2026-11-30',
    daily: visibleRows, dailyYesterday: [], weekly: visibleRows.map(r => ({ ...r, days: 2 })),
    ...(mode === 'competitive' ? {
      records: { mixed: rows[0] }, overall: rows.map(r => ({ ...r, categories: 2 })),
      categories: Object.fromEntries(categories.map(c => [c.id, rows])),
      achievements: rows.map(r => ({ ...r, points: 25, count: 3 }))
    } : {})
  };
  return {
    '/api/auth/me': account, '/api/categories': { categories, features, competitionMode: mode }, '/api/me': me,
    '/api/lessons/progress': {ok:true,progress:{lessons:{},resume:{}}},
    '/api/reference/favorites': {ok:true,favorites:[]},
    '/api/playbooks': {ok:true,mine:[],team:[]},
    '/api/progress': {features,competitionMode:mode,scored:{rounds:3,answered:30,correct:24,points:3450},coverage:{of:50,seen:20,right:16,first:12,topics:[{id:'linux-cli',name:'Linux Command Line',of:50,seen:20,right:16,first:12}]},retention:{tracked:12,recalled:5,stable:2,due:3},lessons:{total:24,completed:2,started:1,topics:{'ssh-troubleshooting':{total:6,completed:2,started:1}}},achievements:{count:0,recent:[]}},
    '/api/boards': boards,
    ...(mode === 'collaborative' ? { '/api/team-progress': available ?
      { available: false, reason: 'private-progress' } :
      { available: false, reason: 'private-progress' } } : {})
  };
}
export async function installTeamFixture(page, mode, options) {
  // Synthetic users have no real cookie. Serve the same authored module bytes in
  // this fixture only; game.spec.js exercises real protected asset authorization.
  for (const module of ['lessons.mjs','reference.mjs']) {
    const source=readFileSync(new URL('../../public/'+module,import.meta.url),'utf8');
    await page.route('**/'+module,route=>route.fulfill({contentType:'text/javascript',body:source}));
  }
  const responses = teamResponses(mode, options);
  const unexpected = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET' || !Object.hasOwn(responses, path)) {
      unexpected.push(request.method() + ' ' + path);
      return route.fulfill({ status: 501, json: { error: 'Unexpected fixture request' } });
    }
    return route.fulfill({ json: responses[path], headers: { 'X-RootTrainer-Competition-Mode': mode } });
  });
  return unexpected;
}
