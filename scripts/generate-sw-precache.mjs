import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { sep } from 'node:path';

const template = readFileSync('public/sw.js', 'utf8');
const files = readdirSync('dist', { recursive: true })
  .map((file) => file.split(sep).join('/'))
  .filter((file) => /^(?:_expo\/static|assets)\/.*\.(?:m?js|css|ttf|otf|woff2?|wav|png)$/i.test(file))
  .sort();
const assets = [
  '/', '/index.html', '/manifest.json', '/apple-touch-icon.png',
  '/icon-192.png', '/icon-512.png',
  ...files.map((file) => '/' + file),
];

const hash = createHash('sha256').update(template);
for (const path of assets.slice(1)) {
  hash.update(path).update(readFileSync('dist' + path));
}
const revision = hash.digest('hex').slice(0, 12);
const worker = template
  .replace('__CACHE_NAME__', revision)
  .replace('[/* __PRECACHE_ASSETS__ */]', () => JSON.stringify(assets, null, 2));
assert(worker.includes('muscle-lab-pwa-' + revision));
assert(files.some((file) => file.endsWith('.js') && worker.includes(file)));
writeFileSync('dist/sw.js', worker);
console.log(`Precached ${assets.length} URLs in muscle-lab-pwa-${revision}`);
