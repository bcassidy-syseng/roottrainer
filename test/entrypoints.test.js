import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as entry from '../src/worker.js';

// workerd refuses to start a Worker whose entry module has a named export that is not a
// class or an ExportedHandler ("Incorrect type for map entry ..."). The Node stubs never
// caught this, so the first real start (wrangler dev in browser CI) crashed. Guard it here.
test('the Worker entry module exports only the default handler and classes', () => {
  assert.equal(typeof entry.default?.fetch, 'function');
  for (const [name, value] of Object.entries(entry)) {
    if (name === 'default') continue;
    assert.equal(typeof value, 'function', `named export "${name}" would crash workerd at startup`);
  }
});
