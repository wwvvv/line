import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const base = path.resolve('public/reference/player');
const manifestPath = path.join(base, 'manifest.json');
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
const records = JSON.parse(await fs.readFile('evidence/player/hls-responses.json', 'utf8'));
async function fetchPublic(source) {
  if (new URL(source).hostname !== 'storyline.cece.com') throw new Error('Unexpected media host');
  const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Media HTTP ${response.status}`);
  return response;
}
const candidates = [];
for (const source of new Set(records.map(record => record.source).filter(source => source.endsWith('/720p/index.m3u8')))) {
  const text = await (await fetchPublic(source)).text();
  if (!text.startsWith('#EXTM3U') || !text.includes('#EXT-X-ENDLIST') || text.includes('#EXT-X-KEY') || text.includes('#EXT-X-MAP')) throw new Error('Only observed unencrypted, simple VOD fixtures are supported');
  const duration = [...text.matchAll(/#EXTINF:([\d.]+)/g)].reduce((sum, item) => sum + Number(item[1]), 0);
  candidates.push({ source, text, duration });
}
console.log('DURATIONS', JSON.stringify(candidates.map(({ source, duration }) => ({ source, duration }))));
const matches = candidates.filter(item => Math.abs(item.duration - 7.233333) < .08);
if (matches.length !== 1) throw new Error('Opening clip identity ambiguous by captured duration; require further observation');
const opening = matches[0];
const directory = path.join(base, 'opening');
await fs.mkdir(directory, { recursive: true });
const segments = [];
const localLines = [];
let total = 0;
for (const line of opening.text.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) { localLines.push(line); continue; }
  const source = new URL(line, opening.source).href;
  const response = await fetchPublic(source);
  const bytes = Buffer.from(await response.arrayBuffer());
  total += bytes.length;
  if (total > 40 * 1024 * 1024 || segments.length >= 16) throw new Error('Opening reference budget exceeded');
  const file = `segment-${String(segments.length).padStart(2, '0')}.ts`;
  await fs.writeFile(path.join(directory, file), bytes);
  segments.push({ file, source, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  localLines.push(file);
}
await fs.writeFile(path.join(directory, 'index.m3u8'), localLines.join('\n'));
// Preserve an earlier diagnostic TS segment outside the served directory; it was never an MP4.
const invalid = path.join(base, 'title-loop.mp4');
try { await fs.rename(invalid, 'evidence/player/quarantined-title-segment.ts'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
delete manifest.media.titleLoop;
manifest.media.opening = { file: 'opening/index.m3u8', source: opening.source, duration: opening.duration, attribution: 'Unique captured 720p VOD playlist matching the observed 7.233333-second opening. Visually verify before acceptance.', segments };
const titleMatches = candidates.filter(item => Math.abs(item.duration - 10.041667) < .03);
if (titleMatches.length !== 1) throw new Error('Title loop identity ambiguous');
const title = titleMatches[0];
const titleDirectory = path.join(base, 'title-loop');
await fs.mkdir(titleDirectory, { recursive: true });
const titleSegments = [], titleLines = [];
let titleBytes = 0;
for (const line of title.text.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) { titleLines.push(line); continue; }
  const source = new URL(line, title.source).href;
  const bytes = Buffer.from(await (await fetchPublic(source)).arrayBuffer());
  titleBytes += bytes.length;
  if (titleBytes > 40 * 1024 * 1024 || titleSegments.length >= 16) throw new Error('Title fixture budget exceeded');
  const file = `segment-${String(titleSegments.length).padStart(2, '0')}.ts`;
  await fs.writeFile(path.join(titleDirectory, file), bytes);
  titleSegments.push({ file, source, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  titleLines.push(file);
}
await fs.writeFile(path.join(titleDirectory, 'index.m3u8'), titleLines.join('\n'));
manifest.media.titleLoop = { file: 'title-loop/index.m3u8', source: title.source, duration: title.duration, segments: titleSegments };
await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
console.log(`LOCAL HLS ${segments.length} segments, ${total} bytes`);
