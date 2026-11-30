#!/usr/bin/env bash
#
# Generates the Safari macOS container project from a release zip.
#
#   scripts/safari-project.sh web-ext-artifacts/worth_it_-0.7.1.zip
#   scripts/safari-project.sh web-ext-artifacts/worth_it_-0.7.1.zip build/safari-test
#
# Safari is the one store that does not take the zip. It takes a macOS app with
# the extension inside it, and Apple builds the scaffolding for that app with a
# tool that ships inside Xcode. The project it writes is generated per build and
# never committed: the extension source stays the single source of truth, the
# zip that goes to Safari is the same artifact the other three stores got, and
# the manifest is used unchanged -- Safari reads `background.scripts` and runs
# the background as a document, which the `typeof importScripts` guard in
# background/background.js already covers.
#
# Everything the packager gets wrong or forgets is corrected here, because
# regenerating resets all of it: see docs/safari/README.md.
#
# Prints PROJECT= and SCHEME= on stdout for a caller to read; progress goes to
# stderr.

set -euo pipefail

TOOL=safari-project

# Permanent. The App Store record is bound to these, and the extension's
# identifier has to sit under the app's for Safari to load it from the
# container. Changing either means a new app record.
APP_NAME='Worth It'
APP_ID='com.whogivadam.worthit'
EXT_ID='com.whogivadam.worthit.Extension'

# The packager reads `--bundle-identifier` as the app's, then derives both real
# identifiers from it: the extension gets `<given>.Extension`, which is what we
# want, and the app gets the *parent* of the given identifier plus a slug of
# `--app-name` -- `com.whogivadam.Worth-It`. So this flag is the extension's
# identifier minus `.Extension`, and the app's is corrected afterwards.
BUNDLE_FLAG="$APP_ID"

APP_ICON='safari/icon-1024.png'

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)

die() {
  printf '%s: %s\n' "$TOOL" "$1" >&2
  exit 1
}

note() {
  printf '%s: %s\n' "$TOOL" "$1" >&2
}

# One resolved build setting, read the only way Xcode 27 can be trusted to
# report it. The project file itself is JSON now, and what is written in it is
# not necessarily what the target resolves to.
setting() { # <target> <setting>
  local json
  json=$(xcodebuild -showBuildSettings -json -project "$project" -target "$1" 2>/dev/null) \
    || die "xcodebuild could not read the build settings of target \"$1\""
  printf '%s' "$json" | plutil -extract "0.buildSettings.$2" raw -o - - 2>/dev/null \
    || die "target \"$1\" declares no $2"
}

expect() { # <what> <got> <wanted>
  [ "$2" = "$3" ] || die "$1 is $2, expected $3"
  note "  $1 = $2"
}

# --- arguments ---------------------------------------------------------------

zip=${1:-}
out=${2:-build/safari}

[ -n "$zip" ] || die "usage: scripts/safari-project.sh <release.zip> [out-dir]"

case $out in
  '' | '/' | '.' | '..') die "refusing to use \"$out\" as the output directory" ;;
esac
[ "$(cd -- "$(dirname -- "$out")" 2>/dev/null && pwd)/$(basename -- "$out")" != "$root" ] \
  || die 'refusing to use the repository root as the output directory'

# --- the machine -------------------------------------------------------------

[ "$(uname -s)" = Darwin ] \
  || die "Safari packaging needs macOS and Xcode; this is $(uname -s)"

command -v xcodebuild >/dev/null 2>&1 \
  || die 'xcodebuild is not on PATH -- install Xcode from the App Store'

developer=$(xcode-select -p 2>/dev/null) \
  || die 'xcode-select cannot find a developer directory -- install Xcode'

case $developer in
  *CommandLineTools*)
    die "xcode-select points at the Command Line Tools ($developer), which do not carry the
  web extension packager. Install Xcode and point at it:
      sudo xcode-select -s /Applications/Xcode.app" ;;
esac

packager=$(xcrun --find safari-web-extension-packager 2>/dev/null \
  || xcrun --find safari-web-extension-converter 2>/dev/null) \
  || die "neither safari-web-extension-packager nor safari-web-extension-converter is in
  $developer -- is this a full Xcode?"

note "$(xcodebuild -version | head -1), $(basename "$packager")"

# The packager rewrites the project in place, and Xcode holds its own idea of a
# project it has open. A regeneration under an open project produces a build
# from stale settings, which is the kind of failure that looks like a bug in
# this script.
if pgrep -x Xcode >/dev/null 2>&1; then
  note 'warning: Xcode is running. Close this project in Xcode before archiving --
  a project regenerated under an open Xcode builds from what Xcode still has in memory.'
fi

# --- inputs ------------------------------------------------------------------

[ -f "$zip" ] \
  || die "$zip does not exist -- \`npm run chrome:zip\` fetches the latest release zip"

[ -f "$root/$APP_ICON" ] \
  || die "$APP_ICON is missing -- run \`node scripts/build-icons.mjs\`"

# --- generate ----------------------------------------------------------------

note "clearing $out"
rm -rf -- "$out"
mkdir -p -- "$out/ext"

unzip -q "$zip" -d "$out/ext" || die "$zip could not be unpacked"
note "unpacked $(basename "$zip") into $out/ext"

node "$root/scripts/safari-prepare.mjs" "$out/ext" "$root/$APP_ICON"

note "running $(basename "$packager")"
# Its own progress joins ours on stderr, so stdout carries nothing but the two
# values at the end -- #163 reads them.
"$packager" "$out/ext" \
  --project-location "$out" \
  --app-name "$APP_NAME" \
  --bundle-identifier "$BUNDLE_FLAG" \
  --macos-only \
  --copy-resources \
  --swift \
  --no-open \
  --no-prompt \
  --force \
  >&2 || die 'the packager failed'

# --- the project it wrote ----------------------------------------------------

project=$(find "$out" -maxdepth 2 -name '*.xcodeproj' -print | sort | head -1)
[ -n "$project" ] || die "the packager wrote no .xcodeproj under $out"

# Xcode 27 writes project.xcproj (JSON); earlier Xcodes write project.pbxproj
# (the old plist). Either is edited below, so only its presence matters here.
projectfile=''
for candidate in project.xcproj project.pbxproj; do
  if [ -f "$project/$candidate" ]; then
    projectfile="$project/$candidate"
    break
  fi
done
[ -n "$projectfile" ] \
  || die "$project holds neither project.xcproj nor project.pbxproj"

ext_target="$APP_NAME Extension"

expect 'the app target product type' \
  "$(setting "$APP_NAME" PRODUCT_TYPE)" com.apple.product-type.application
expect 'the extension target product type' \
  "$(setting "$ext_target" PRODUCT_TYPE)" com.apple.product-type.app-extension

# --- correct the app's bundle identifier -------------------------------------

app_id=$(setting "$APP_NAME" PRODUCT_BUNDLE_IDENTIFIER)
if [ "$app_id" != "$APP_ID" ]; then
  note "the packager gave the app $app_id"
  node "$root/scripts/safari-bundle-id.mjs" "$projectfile" "$app_id" "$APP_ID"
fi

# --- assert ------------------------------------------------------------------

note "asserting what $(basename "$projectfile") resolves to"
expect 'the app bundle identifier' "$(setting "$APP_NAME" PRODUCT_BUNDLE_IDENTIFIER)" "$APP_ID"
expect 'the extension bundle identifier' \
  "$(setting "$ext_target" PRODUCT_BUNDLE_IDENTIFIER)" "$EXT_ID"

# scripts/safari-settings.sh passes the version, the build number, the category
# and ITSAppUsesNonExemptEncryption as INFOPLIST_KEY_* overrides, which Xcode
# merges into the built Info.plist only while it is generating one. If a future
# packager stops generating it, those four values have to be written into the
# built plist with PlistBuddy instead -- see docs/safari/README.md -- so this is
# worth failing on rather than discovering in App Store validation.
for target in "$APP_NAME" "$ext_target"; do
  expect "GENERATE_INFOPLIST_FILE on \"$target\"" \
    "$(setting "$target" GENERATE_INFOPLIST_FILE)" YES
done

# --- report ------------------------------------------------------------------

scheme=$(xcodebuild -list -json -project "$project" \
  | plutil -extract project.schemes.0 raw -o - -) \
  || die "$project declares no scheme"

note 'the project is generated per build and is not committed.'
printf 'PROJECT=%s\n' "$project"
printf 'SCHEME=%s\n' "$scheme"
