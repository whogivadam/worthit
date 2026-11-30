// The parts of Safari packaging that are worth testing away from Xcode.
//
// scripts/safari-project.sh orchestrates the macOS tools; everything here is
// file surgery on the generated project and on the build copy of the
// extension, which is where this packaging can go quietly wrong:
//
//   - the App Store wants a build number that rises with every version, and
//     the version string itself is not one;
//   - Apple's packager derives the container app's bundle identifier from the
//     app *name*, so it has to be corrected after generation;
//   - the macOS app icon has to be declared in the manifest for the packager
//     to see it, and that declaration must never reach the committed manifest.

/**
 * The CFBundleVersion for a release: major * 10000 + minor * 100 + patch.
 *
 * App Store Connect requires a build number strictly greater than every build
 * already uploaded for the same version string, and compares it numerically.
 * Deriving it from the version keeps the two in step with nothing to remember
 * at release time -- 0.7.1 is 701, 1.2.3 is 10203 -- and it rises with semver
 * order as long as minor and patch stay below 100, which the two-digit fields
 * make a hard limit rather than a convention.
 */
export function buildNumber(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version).trim());
  if (!match) {
    throw new Error(`"${version}" is not a major.minor.patch version`);
  }
  const [major, minor, patch] = match.slice(1).map(Number);
  if (minor > 99 || patch > 99) {
    throw new Error(
      `${version} cannot become a build number: minor and patch have two digits each, `
      + 'so a release past .99 would not be greater than the one before it',
    );
  }
  return major * 10000 + minor * 100 + patch;
}

/** Escapes a literal for use inside a regular expression. */
function literal(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Rewrites one PRODUCT_BUNDLE_IDENTIFIER value in an Xcode project file.
 *
 * Both project formats are text-edited rather than parsed. Xcode 27 writes
 * `project.xcproj`, which is JSON with trailing commas -- not JSON a parser
 * will take, and re-emitting it would reorder and reformat a file Xcode owns.
 * `project.pbxproj`, the old plist format, has no parser here at all. A
 * targeted replacement of the one value needs neither.
 *
 * It is keyed on the wrong value rather than on the target, which is what makes
 * one edit serve both formats. That is only safe because the two identifiers
 * differ: the packager gives the app `com.<org>.<App-Name>` and the extension
 * `com.<org>.<app>.Extension`, so the app's value appears nowhere else. Caller
 * asserts the result against xcodebuild either way.
 */
export function setBundleIdentifier(text, { from, to }) {
  if (!from || !to) throw new Error('setBundleIdentifier needs both from and to');
  if (from === to) throw new Error(`the bundle identifier is already ${to}`);

  const json = new RegExp(`("PRODUCT_BUNDLE_IDENTIFIER"\\s*:\\s*")${literal(from)}(")`, 'g');
  // The backreference keeps the quoting as it was: pbxproj quotes a value only
  // when it has to, and `com.whogivadam.Worth-It` has to for the hyphen.
  const pbxproj = new RegExp(
    `(PRODUCT_BUNDLE_IDENTIFIER\\s*=\\s*)("?)${literal(from)}\\2(;)`,
    'g',
  );

  let changed = 0;
  const replaced = text
    .replace(json, (whole, before, after) => {
      changed += 1;
      return `${before}${to}${after}`;
    })
    .replace(pbxproj, (whole, before, quote, after) => {
      changed += 1;
      return `${before}${quote}${to}${quote}${after}`;
    });

  return { text: replaced, changed };
}

/**
 * Declares an extra icon in a manifest, for the build copy only.
 *
 * The packager builds the macOS AppIcon from the largest icon the manifest
 * declares, and the committed manifest declares nothing above 128px because no
 * browser would use it and scripts/check-zip.mjs refuses an icon the manifest
 * does not reference. So the 1024px icon is declared here instead, in the copy
 * unpacked from the release zip.
 */
export function declareIcon(manifestText, size, file) {
  const manifest = JSON.parse(manifestText);
  if (!manifest.icons) throw new Error('the manifest declares no icons');
  if (manifest.icons[size]) {
    throw new Error(`the manifest already declares a ${size}px icon (${manifest.icons[size]})`);
  }
  manifest.icons[size] = file;
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
