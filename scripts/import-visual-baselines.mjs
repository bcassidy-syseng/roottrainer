// Explicit import of reviewed Linux CI artifact PNGs. No network, no Git writes,
// no overwrite, no automatic approval. Extract only the artifact from a reviewed run.
import { readdir, readFile, mkdir, writeFile, lstat } from 'node:fs/promises';
import { resolve, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
const [directory, flag, ...extra] = process.argv.slice(2);
if (!directory || flag !== '--approved' || extra.length) {
  console.error('Usage: node scripts/import-visual-baselines.mjs <extracted-artifact-directory> --approved');
  process.exit(1);
}
const root = resolve(directory);
const target = fileURLToPath(new URL('../e2e/team-modes.spec.js-snapshots/', import.meta.url));
const expected = new Map();
for (const mode of ['collaborative', 'friendly', 'competitive'])
  for (const surface of ['home', 'team'])
    for (const width of [320, 390, 768, 1280]) {
      const project = width < 768 ? 'mobile-chromium' : 'desktop-chromium';
      const stem = 'visual-' + mode + '-' + surface + '-' + width;
      expected.set(stem + '.png', { width, project, destination: join(target, stem + '-' + project + '-linux.png') });
    }
const found = new Map();
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  for (const file of await readdir(join(root, entry.name), { withFileTypes: true })) {
    if (!file.isFile() || !expected.has(file.name)) continue;
    const spec = expected.get(file.name);
    if (!entry.name.endsWith('-' + spec.project)) throw Error('Wrong project: ' + file.name);
    if (found.has(file.name)) throw Error('Duplicate candidate: ' + file.name);
    const bytes = await readFile(join(root, entry.name, file.name));
    if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
        bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR' ||
        bytes.readUInt32BE(16) !== spec.width || bytes.readUInt32BE(20) === 0)
      throw Error('Invalid candidate PNG header or width: ' + file.name);
    found.set(file.name, bytes);
  }
}
if (found.size !== expected.size) throw Error('Missing candidates: ' + [...expected.keys()].filter(k => !found.has(k)).join(', '));
// Validate every destination before writing anything. wx is also a race-safe no-overwrite check.
for (const { destination } of expected.values()) {
  try { await lstat(destination); throw Error('Refusing to replace ' + basename(destination)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
await mkdir(target, { recursive: true });
for (const [name, bytes] of found) await writeFile(expected.get(name).destination, bytes, { flag: 'wx' });
console.log('Imported ' + found.size + ' reviewed baseline candidates. Inspect and commit explicitly; enable strict CI only after review.');
