// Adds the macOS app icon to an unpacked copy of the extension.
//
//   node scripts/safari-prepare.mjs <ext dir> <icon>
//
// Two edits, both to the build copy and never to the repository: the icon is
// copied in beside the extension's own, and declared in that copy's manifest so
// Apple's packager finds it. scripts/lib/safari.mjs says why it cannot simply
// be declared in the committed manifest.

import fs from 'node:fs';
import path from 'node:path';
import { declareIcon } from './lib/safari.mjs';

const SIZE = '1024';

const [dir, icon] = process.argv.slice(2);

if (!dir || !icon) {
  console.error('safari-prepare: usage: node scripts/safari-prepare.mjs <ext dir> <icon>');
  process.exit(1);
}

const manifestFile = path.join(dir, 'manifest.json');

for (const required of [manifestFile, icon]) {
  if (!fs.existsSync(required)) {
    console.error(`safari-prepare: ${required} does not exist`);
    process.exit(1);
  }
}

const target = path.posix.join('icons', `icon-${SIZE}.png`);

let manifest;
try {
  manifest = declareIcon(fs.readFileSync(manifestFile, 'utf8'), SIZE, target);
} catch (error) {
  console.error(`safari-prepare: ${manifestFile}: ${error.message}`);
  process.exit(1);
}

fs.mkdirSync(path.join(dir, 'icons'), { recursive: true });
fs.copyFileSync(icon, path.join(dir, target));
fs.writeFileSync(manifestFile, manifest);

console.error(`safari-prepare: ${target} copied in and declared, in the build copy only`);
