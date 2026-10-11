import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const directory = 'evidence/comparison';
const results = [];
const options = { threshold: 0.1, includeAA: false };
for (const device of ['desktop', 'mobile']) {
  const sourceBytes = await fs.readFile(`${directory}/${device}-source.png`);
  const localBytes = await fs.readFile(`${directory}/${device}-local.png`);
  const reference = PNG.sync.read(sourceBytes);
  const actual = PNG.sync.read(localBytes);
  if (reference.width !== actual.width || reference.height !== actual.height) {
    results.push({ device, comparable: false, reason: 'Screenshot dimensions differ', source: [reference.width, reference.height], local: [actual.width, actual.height] });
    process.exitCode = 1;
    continue;
  }
  const { width, height } = reference;
  const difference = new PNG({ width, height });
  const differingPixels = pixelmatch(reference.data, actual.data, difference.data, width, height, options);
  let exactDifferent = 0;
  for (let offset = 0; offset < reference.data.length; offset += 4) {
    if (reference.data[offset] !== actual.data[offset] || reference.data[offset + 1] !== actual.data[offset + 1] || reference.data[offset + 2] !== actual.data[offset + 2] || reference.data[offset + 3] !== actual.data[offset + 3]) exactDifferent++;
  }
  await fs.writeFile(`${directory}/${device}-diff.png`, PNG.sync.write(difference));
  results.push({ device, comparable: true, width, height, totalPixels: width * height, differingPixels, differingPercent: +(100 * differingPixels / (width * height)).toFixed(4), exactDifferentPixels: exactDifferent, exactDifferentPercent: +(100 * exactDifferent / (width * height)).toFixed(4), pixelIdentical: exactDifferent === 0, sourceSha256: createHash('sha256').update(sourceBytes).digest('hex'), localSha256: createHash('sha256').update(localBytes).digest('hex') });
}
const report = {
  createdAt: new Date().toISOString(),
  implementation: 'pixelmatch 8.0.0 + pngjs 7.0.0; API usage follows https://github.com/mapbox/pixelmatch',
  options,
  interpretation: 'Difference percentages apply only to these normalized screenshots. They are not whole-product completion percentages or a pixel-perfect acceptance claim. Exact differences include antialiasing; thresholded differences exclude detected antialiasing.',
  results,
};
await fs.writeFile(`${directory}/pixel-report.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
