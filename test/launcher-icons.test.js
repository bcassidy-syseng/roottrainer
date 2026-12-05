import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url));
const manifest = JSON.parse(read('manifest.webmanifest'));
const html = read('index.html').toString('utf8');
const assets = [
  ['apple-touch-icon.png', 180, '5082e9ce6044559d6ed4237224871a6147ab60c3'],
  ['icon-192.png', 192, '3fdc8ac897a9809d5a2aab0703f7a37874de0114'],
  ['icon-512.png', 512, 'e2e4f21724084e1dc073945a26391d1e7b50cfa7'],
  ['icon-maskable-192.png', 192, 'ab67c599ae6de6b2511f58b5f327ebb5a152c882'],
  ['icon-maskable-512.png', 512, '3eb7806809fa616cbafcf4063023e28a98004632']
];
test('launcher assets match the approved opaque glossy artwork and declared dimensions', () => {
  for (const [name, size, sha] of assets) {
    const png = read(name);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
    assert.equal(png.subarray(12,16).toString(), 'IHDR', name);
    assert.equal(png.readUInt32BE(16), size, name);
    assert.equal(png.readUInt32BE(20), size, name);
    assert.equal(png[25], 2, name + ' is opaque RGB');
    const hash = createHash('sha1').update('blob ' + png.length + '\0').update(png).digest('hex');
    assert.equal(hash, sha, name + ' must preserve the approved asset');
  }
});
test('manifest retains install identity and separates standard from maskable icons', () => {
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.icons.map(({src,sizes,type,purpose}) => [src,sizes,type,purpose]), [
    ['/icon-192.png','192x192','image/png','any'],
    ['/icon-512.png','512x512','image/png','any'],
    ['/icon-maskable-192.png','192x192','image/png','maskable'],
    ['/icon-maskable-512.png','512x512','image/png','maskable']
  ]);
  assert.ok(html.includes('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">'));
  assert.ok(html.includes('<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">'));
});

test('login and signed-in headers share the official glossy logo', () => {
  const app = read('app.js').toString('utf8');
  assert.ok(app.includes('const LOGO = \'<img class="brand-icon" src="/icon-192.png"'));
  assert.match(app, /class="brand home"[^\n]+\+ LOGO \+/);
  assert.match(app, /const BRAND = [^\n]+\+ LOGO \+/);
  assert.ok(html.includes('.brand .brand-icon{'));
  assert.ok(html.includes('.login .brand .brand-icon{'));
});
