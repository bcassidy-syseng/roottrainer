import test from 'node:test';
import assert from 'node:assert/strict';
import { combineInvites } from '../scripts/invites.mjs';

const a = 'a'.repeat(32), b = 'b'.repeat(32);
const main = JSON.stringify({ work: a });

test('the main secret alone is unchanged', () => {
  for (const extra of [undefined, '', '  \n']) assert.deepEqual(JSON.parse(combineInvites(main, extra)), { work: a });
});
test('the extra secret adds teams', () => {
  assert.deepEqual(JSON.parse(combineInvites(main, JSON.stringify({ friends: b }))), { work: a, friends: b });
});
test('bad or clashing extra secrets stop the deploy without printing values', () => {
  const secret = 'do-not-print-this-code-0123456789';
  for (const extra of [secret, '[]', '{}', JSON.stringify({ work: secret }), JSON.stringify({ friends: a }),
    JSON.stringify({ friends: 'short' }), JSON.stringify({ 'Bad Name': secret })]) {
    assert.throws(() => combineInvites(main, extra), e => !e.message.includes(secret.slice(0, 8)) && !e.message.includes(a));
  }
});
test('a missing or malformed main secret still fails', () => {
  assert.throws(() => combineInvites('nope', JSON.stringify({ friends: b })), /ROOTTRAINER_INVITES must be/);
});
