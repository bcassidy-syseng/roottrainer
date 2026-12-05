import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL, valid} from '../src/questions.js';

// Pairs that asked the same question with the same correct answer before the
// December 2026 audit. The first ID was rewritten; they must stay distinct.
const split = [
  ['ssh-troubleshooting-0079','ssh-troubleshooting-0012'], ['ssh-troubleshooting-0080','ssh-troubleshooting-0005'],
  ['ssh-troubleshooting-0085','ssh-troubleshooting-0006'], ['ssh-troubleshooting-0091','ssh-troubleshooting-0018'],
  ['boot-recovery-0072','boot-recovery-0003'], ['adm-0111','boot-recovery-0003'], ['boot-recovery-0073','adm-0026'],
  ['boot-recovery-0078','boot-recovery-0025'], ['adm-0127','adm-0013'], ['ans-0104','pb-0031'], ['ans-0105','ans-0029'], ['ans-0105','ans-0080'],
  ['ans-0110','ans-0039'], ['pb-0111','pb-0028'], ['log-collection-0074','log-collection-0010'],
  ['log-collection-0079','log-collection-0008'], ['log-collection-0092','log-collection-0023'],
  ['networking-dns-0073','networking-dns-0037'], ['networking-dns-0083','networking-dns-0014'],
  ['networking-dns-0091','networking-dns-0036'],
];
const norm = s => s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

test('Audit: rewritten duplicates stay valid, active and distinct from the questions they repeated', () => {
  for (const [id, other] of split) {
    const q = POOL.byId[id], o = POOL.byId[other];
    assert.ok(valid(q), id); assert.ok(POOL.byCategory[q.category].includes(id), id); assert.equal(q.difficulty, 1, id);
    assert.notEqual(norm(q.answers[0]), norm(o.answers[0]), id+' repeats the answer of '+other);
  }
});

test('Audit: specific accuracy corrections remain', () => {
  // The answers had been copied from the HTTP 403 question.
  assert.match(POOL.byId['networking-dns-0097'].answers[0], /SNI/);
  assert.match(POOL.byId['networking-dns-0097'].explain, /SNI/);
  // 2>&1 points stderr at stdout, not the reverse.
  assert.doesNotMatch(POOL.byId['cli-0127'].explain, /stdout onto stderr/);
  assert.match(POOL.byId['cli-0127'].explain, /standard error a copy of standard output/);
  // -brief is documented in ip(8), not ip-address(8).
  assert.match(POOL.byId['network-troubleshooting-0071'].source, /\/man8\/ip\.8\.html$/);
});
