// Prints the App Store build number for a version.
//
//   npm run safari:build-number -- 0.7.1   ->  701
//
// Used by scripts/safari-settings.sh, which turns it into the
// CURRENT_PROJECT_VERSION override, and by hand when reading what is already in
// App Store Connect. scripts/lib/safari.mjs says why the formula is this one.

import { buildNumber } from './lib/safari.mjs';

const version = process.argv[2];

if (!version) {
  console.error('safari-build-number: usage: node scripts/safari-build-number.mjs <version>');
  process.exit(1);
}

try {
  console.log(buildNumber(version));
} catch (error) {
  console.error(`safari-build-number: ${error.message}`);
  process.exit(1);
}
