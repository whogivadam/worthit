'use strict';

// Covers the Safari packaging that can be tested without Xcode: the App Store
// build number, the one build setting Apple's packager gets wrong, and the app
// icon that is declared in the build copy of the manifest and nowhere else.
//
// The project generation itself is not tested here -- it needs macOS, Xcode and
// a release zip, and scripts/safari-project.sh asserts its own result against
// `xcodebuild -showBuildSettings`, which is a stronger check than anything this
// suite could make of the file it wrote.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const loadSafari = () => import('../scripts/lib/safari.mjs');

// The two targets as Apple's packager leaves them, given
// `--bundle-identifier com.whogivadam.worthit`: the extension's identifier is
// the one asked for, the app's is the parent of it plus a slug of --app-name.
const WRONG_APP_ID = 'com.whogivadam.Worth-It';
const APP_ID = 'com.whogivadam.worthit';
const EXT_ID = 'com.whogivadam.worthit.Extension';

// Xcode 27 writes project.xcproj: JSON, with trailing commas, so not a file a
// JSON parser will take.
const XCPROJ = `{
  "targets": [
    {
      "name": "Worth It",
      "product-type": "application",
      "build-settings": {
        "MARKETING_VERSION": "1.0",
        "PRODUCT_BUNDLE_IDENTIFIER": "${WRONG_APP_ID}",
        "PRODUCT_NAME": "$(TARGET_NAME)",
      },
    }, {
      "name": "Worth It Extension",
      "product-type": "app-extension",
      "build-settings": {
        "PRODUCT_BUNDLE_IDENTIFIER": "${EXT_ID}",
      },
    },
  ],
}
`;

// What every Xcode before 27 writes, and what the script still has to handle.
// pbxproj quotes a value only when it has to, which a hyphen makes it do.
const PBXPROJ = `/* Begin XCBuildConfiguration section */
\t\t1A /* Release */ = {
\t\t\tbuildSettings = {
\t\t\t\tMARKETING_VERSION = 1.0;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = "${WRONG_APP_ID}";
\t\t\t};
\t\t};
\t\t2B /* Release */ = {
\t\t\tbuildSettings = {
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = ${EXT_ID};
\t\t\t};
\t\t};
/* End XCBuildConfiguration section */
`;

test('the build number is the version packed into decimal fields', async () => {
  const { buildNumber } = await loadSafari();
  assert.equal(buildNumber('0.7.1'), 701);
  assert.equal(buildNumber('1.2.3'), 10203);
  assert.equal(buildNumber('0.0.1'), 1);
  assert.equal(buildNumber('0.10.0'), 1000);
  assert.equal(buildNumber('12.0.0'), 120000);
  // The version about to be released has to be one that packs. Its number is not
  // pinned: release-please bumps manifest.json, and the release job runs this
  // suite before it attaches the zip, so a pinned number would fail the release.
  const { version } = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.ok(buildNumber(version) >= 701, `${version} must have a build number past v0.7.1's`);
});

test('it rises with semver order, which is the whole requirement', async () => {
  const { buildNumber } = await loadSafari();
  // App Store Connect refuses a build number that is not greater than the last
  // one uploaded for the same version, and compares numerically.
  const ascending = [
    '0.0.1', '0.0.2', '0.0.99', '0.1.0', '0.1.1', '0.7.0', '0.7.1', '0.7.2',
    '0.8.0', '0.99.99', '1.0.0', '1.0.1', '1.2.3', '1.99.99', '2.0.0', '10.0.0',
  ];
  const numbers = ascending.map(buildNumber);
  for (let i = 1; i < numbers.length; i += 1) {
    assert.ok(
      numbers[i] > numbers[i - 1],
      `${ascending[i]} (${numbers[i]}) must be greater than `
      + `${ascending[i - 1]} (${numbers[i - 1]})`,
    );
  }
});

test('a version it cannot pack is refused rather than wrapped', async () => {
  const { buildNumber } = await loadSafari();
  // Two digits per field is a limit, not a convention: 0.100.0 would pack to
  // 10000, the same as 1.0.0, and the sequence would stop rising.
  assert.throws(() => buildNumber('0.100.0'), /two digits/);
  assert.throws(() => buildNumber('0.1.100'), /two digits/);
  for (const bad of ['', '1.2', '1.2.3.4', 'v1.2.3', '1.2.3-rc.1', 'x', undefined]) {
    assert.throws(() => buildNumber(bad), /major\.minor\.patch/, `${bad} should be refused`);
  }
});

test('the app identifier is corrected in the JSON project Xcode 27 writes', async () => {
  const { setBundleIdentifier } = await loadSafari();
  const { text, changed } = setBundleIdentifier(XCPROJ, { from: WRONG_APP_ID, to: APP_ID });

  assert.equal(changed, 1);
  assert.match(text, /"PRODUCT_BUNDLE_IDENTIFIER": "com\.whogivadam\.worthit",/);
  assert.ok(!text.includes(WRONG_APP_ID), 'the wrong identifier is gone');
  // The extension's identifier starts with the app's and must survive untouched.
  assert.ok(text.includes(`"PRODUCT_BUNDLE_IDENTIFIER": "${EXT_ID}"`), 'the extension is intact');
  // Nothing else about a file Xcode owns is rewritten.
  assert.equal(
    text.replace(APP_ID, WRONG_APP_ID),
    XCPROJ,
    'only that one value changed',
  );
});

test('and in the pbxproj every earlier Xcode writes', async () => {
  const { setBundleIdentifier } = await loadSafari();
  const { text, changed } = setBundleIdentifier(PBXPROJ, { from: WRONG_APP_ID, to: APP_ID });

  assert.equal(changed, 1);
  // The quotes the hyphen forced are kept, and not left wrapping nothing.
  assert.match(text, /PRODUCT_BUNDLE_IDENTIFIER = "com\.whogivadam\.worthit";/);
  assert.ok(!text.includes(WRONG_APP_ID), 'the wrong identifier is gone');
  assert.match(text, /PRODUCT_BUNDLE_IDENTIFIER = com\.whogivadam\.worthit\.Extension;/);
});

test('a project that does not carry the value is reported, not rewritten', async () => {
  const { setBundleIdentifier } = await loadSafari();
  // If a future packager stops deriving the app identifier from the app name,
  // this returns nothing changed and scripts/safari-bundle-id.mjs exits 1
  // rather than leaving a project nobody looked at.
  const already = XCPROJ.replace(WRONG_APP_ID, APP_ID);
  const { changed } = setBundleIdentifier(already, { from: WRONG_APP_ID, to: APP_ID });
  assert.equal(changed, 0);
});

test('a no-op or an incomplete rewrite is refused outright', async () => {
  const { setBundleIdentifier } = await loadSafari();
  assert.throws(() => setBundleIdentifier(XCPROJ, { from: APP_ID, to: APP_ID }), /already/);
  assert.throws(() => setBundleIdentifier(XCPROJ, { from: '', to: APP_ID }), /both from and to/);
  assert.throws(() => setBundleIdentifier(XCPROJ, { from: APP_ID, to: '' }), /both from and to/);
});

test('the 1024px icon is declared in the build copy of the manifest', async () => {
  const { declareIcon } = await loadSafari();
  const source = fs.readFileSync(path.join(root, 'manifest.json'), 'utf8');
  const built = JSON.parse(declareIcon(source, '1024', 'icons/icon-1024.png'));

  assert.equal(built.icons['1024'], 'icons/icon-1024.png');
  // The icons the browsers use are untouched, and so is everything else.
  const original = JSON.parse(source);
  assert.deepEqual(
    { ...built, icons: original.icons },
    original,
    'nothing but the icons changed',
  );
  for (const [size, file] of Object.entries(original.icons)) {
    assert.equal(built.icons[size], file, `the ${size}px icon is unchanged`);
  }
});

test('declaring it twice is a mistake worth stopping for', async () => {
  const { declareIcon } = await loadSafari();
  const declared = declareIcon(
    fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'),
    '1024',
    'icons/icon-1024.png',
  );
  assert.throws(() => declareIcon(declared, '1024', 'icons/icon-1024.png'), /already declares/);
  assert.throws(() => declareIcon('{}', '1024', 'icons/icon-1024.png'), /no icons/);
});

test('the committed manifest declares no 1024px icon, so the zip carries none', () => {
  // Both halves of the arrangement, asserted together: the icon exists for the
  // packager to find, and the manifest the three other stores get does not
  // mention it -- scripts/check-zip.mjs refuses an icon the manifest does not
  // reference, and would refuse one it does but that is not in the zip.
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.ok(!manifest.icons['1024'], 'manifest.json must not declare the macOS app icon');
  assert.ok(
    !fs.existsSync(path.join(root, 'icons', 'icon-1024.png')),
    'the macOS app icon must live in safari/, not in the extension\'s icons/',
  );
});

test('the macOS app icon is a 1024px opaque PNG, which the App Store requires', () => {
  const file = path.join(root, 'safari', 'icon-1024.png');
  assert.ok(fs.existsSync(file), 'safari/icon-1024.png is missing -- run scripts/build-icons.mjs');

  // IHDR is the first chunk of a PNG: width, height, bit depth, colour type.
  const png = fs.readFileSync(file);
  assert.deepEqual(
    [...png.subarray(0, 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    'not a PNG',
  );
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  assert.equal(png.readUInt32BE(16), 1024);
  assert.equal(png.readUInt32BE(20), 1024);
  // Colour type 2 is truecolour without alpha. The App Store rejects an app
  // icon with an alpha channel.
  assert.equal(png[25], 2, 'the app icon must have no alpha channel');
});
