import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

// Transform only already-captured, public media. No authenticated requests or font files.
const source = path.resolve('evidence/source');
const target = path.resolve('public/reference');
await fs.mkdir(target, { recursive: true });
const manifest = JSON.parse(await fs.readFile(path.join(source, 'images-manifest.json'), 'utf8'));
const copied = [];
for (const entry of manifest) {
  if (!entry.file || !entry.sha256) continue;
  const data = await fs.readFile(path.join(source, entry.file));
  const sha256 = createHash('sha256').update(data).digest('hex');
  if (sha256 !== entry.sha256) throw new Error(`Evidence checksum mismatch: ${entry.file}`);
  const filename = path.basename(entry.file);
  await fs.writeFile(path.join(target, filename), data);
  copied.push({ filename, sha256, bytes: data.length, source: entry.url, rights: 'Source-site media; local reference use. Separate clearance required before publication.' });
}
const video = '17c034343a632c637dae.mp4';
const videoBytes = await fs.readFile(path.join(source, 'videos', video));
await fs.writeFile(path.join(target, video), videoBytes);
copied.push({ filename: video, sha256: createHash('sha256').update(videoBytes).digest('hex'), bytes: videoBytes.length, source: 'https://storyline.cece.com/prod/storyline/cover-banner/ses_c9d20c07-393/0366e336.mp4', rights: 'Source-site media; local reference use. Separate clearance required before publication.' });
const collected = JSON.parse(await fs.readFile(path.join(source, 'observed-icons.json'), 'utf8'));
const needed = ['ai-generate-filled', 'home', 'folder', 'image', 'globe', 'sun', 'moon', 'message-circle', 'menu', 'x', 'chevron-left', 'chevron-right', 'chevron-down', 'plus', 'arrow-up', 'magic-pencil', 'square-pen', 'sparkles', 'rotate', 'search', 'eye', 'eye-round', 'copy', 'heart', 'heart-round', 'star', 'play', 'check', 'video', 'music', 'upload', 'layout-grid', 'more-horizontal', 'inbox', 'film'];
const symbols = [];
for (const name of needed) {
  const symbol = collected.symbols.find(s => s.includes(`id="i-${name}"`));
  if (symbol && !/<script|\son\w+\s*=|(?:href|src)=["'](?:https?:|javascript:)/i.test(symbol)) symbols.push(symbol);
  else console.log(`ICON_NOT_CAPTURED ${name}`);
}
await fs.writeFile(path.join(target, 'icons.svg'), `<svg xmlns="http://www.w3.org/2000/svg"><defs>${symbols.join('\n')}</defs></svg>\n`);
await fs.writeFile(path.join(target, 'manifest.json'), JSON.stringify(copied, null, 2) + '\n');
console.log(JSON.stringify({ media: copied.length, bytes: copied.reduce((s,x)=>s+x.bytes,0), icons: symbols.length }, null, 2));
