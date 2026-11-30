// Corrects one PRODUCT_BUNDLE_IDENTIFIER in a generated Xcode project.
//
//   node scripts/safari-bundle-id.mjs <project file> <wrong id> <right id>
//
// Apple's packager names the container app's identifier after the app name, so
// the generated project has to be edited before it can be archived against the
// App Store record. scripts/safari-project.sh calls this and then asserts the
// result against `xcodebuild -showBuildSettings`; it is the assertion, not this
// edit, that decides whether the project is usable.

import fs from 'node:fs';
import { setBundleIdentifier } from './lib/safari.mjs';

const [file, from, to] = process.argv.slice(2);

if (!file || !from || !to) {
  console.error(
    'safari-bundle-id: usage: node scripts/safari-bundle-id.mjs <project file> <from> <to>',
  );
  process.exit(1);
}

if (!fs.existsSync(file)) {
  console.error(`safari-bundle-id: ${file} does not exist`);
  process.exit(1);
}

let result;
try {
  result = setBundleIdentifier(fs.readFileSync(file, 'utf8'), { from, to });
} catch (error) {
  console.error(`safari-bundle-id: ${error.message}`);
  process.exit(1);
}

if (!result.changed) {
  console.error(`safari-bundle-id: ${file} declares no PRODUCT_BUNDLE_IDENTIFIER of ${from}`);
  process.exit(1);
}

fs.writeFileSync(file, result.text);
console.error(
  `safari-bundle-id: ${from} -> ${to} (${result.changed} `
  + `declaration${result.changed === 1 ? '' : 's'})`,
);
