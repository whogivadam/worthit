#!/usr/bin/env bash
#
# Archives the generated Safari project, signed, and uploads it to App Store
# Connect. It does not submit anything for review: scripts/asc-submit.mjs does.
#
#   scripts/safari-archive.sh <project.xcodeproj> <scheme> <version>
#
# Run scripts/safari-signing.sh setup first; it provides SIGN_APP,
# SIGN_INSTALLER, PROFILE_APP, PROFILE_EXT and ASC_KEY_PATH. APPLE_TEAM_ID,
# ASC_KEY_ID and ASC_ISSUER_ID come from the secrets.

set -euo pipefail

TOOL=safari-archive
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

die() {
  printf '%s: %s\n' "$TOOL" "$1" >&2
  exit 1
}

project=${1:-}
scheme=${2:-}
version=${3:-}
[ $# -eq 3 ] || die 'usage: scripts/safari-archive.sh <project.xcodeproj> <scheme> <version>'

for name in APPLE_TEAM_ID SIGN_APP SIGN_INSTALLER PROFILE_APP PROFILE_EXT ASC_KEY_PATH ASC_KEY_ID \
  ASC_ISSUER_ID RUNNER_TEMP; do
  [ -n "${!name:-}" ] || die "$name is not set -- run scripts/safari-signing.sh setup first"
done

archive="$RUNNER_TEMP/WorthIt.xcarchive"
options="$RUNNER_TEMP/ExportOptions.plist"

# No value contains a space; safari-settings.sh promises that.
read -r -a settings <<< "$("$here/safari-settings.sh" "$version")"

# A setting on the command line applies to every target, but each target needs
# its own profile. So the specifier is looked up by target name, which Xcode
# expands per target: "Worth It Extension" -> WORTHIT_PROFILE_Worth_It_Extension.
# shellcheck disable=SC2016 # the $( ) are Xcode's, not the shell's
settings+=(
  "DEVELOPMENT_TEAM=$APPLE_TEAM_ID"
  'CODE_SIGN_STYLE=Manual'
  "CODE_SIGN_IDENTITY=$SIGN_APP"
  "WORTHIT_PROFILE_Worth_It=$PROFILE_APP"
  "WORTHIT_PROFILE_Worth_It_Extension=$PROFILE_EXT"
  'PROVISIONING_PROFILE_SPECIFIER=$(WORTHIT_PROFILE_$(TARGET_NAME:identifier))'
)

# Checked rather than assumed: a wrong profile otherwise surfaces as a signing
# error at the end of the archive.
expect_profile() { # <target> <uuid>
  local got
  got=$(xcodebuild -showBuildSettings -json -project "$project" -target "$1" "${settings[@]}" \
    2>/dev/null | plutil -extract 0.buildSettings.PROVISIONING_PROFILE_SPECIFIER raw -o - -) \
    || die "could not read the profile of target \"$1\""
  [ "$got" = "$2" ] || die "target \"$1\" resolved to profile \"$got\", expected $2"
}
expect_profile 'Worth It' "$PROFILE_APP"
expect_profile 'Worth It Extension' "$PROFILE_EXT"

xcodebuild -project "$project" -scheme "$scheme" -configuration Release \
  -destination 'generic/platform=macOS' -archivePath "$archive" "${settings[@]}" archive

# manageAppVersionAndBuildNumber is off because Xcode otherwise renumbers the
# build on upload, and asc-submit.mjs looks for the number we gave it.
cat > "$options" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>$APPLE_TEAM_ID</string>
  <key>signingStyle</key><string>manual</string>
  <key>signingCertificate</key><string>$SIGN_APP</string>
  <key>installerSigningCertificate</key><string>$SIGN_INSTALLER</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>provisioningProfiles</key>
  <dict>
    <key>com.whogivadam.worthit</key><string>$PROFILE_APP</string>
    <key>com.whogivadam.worthit.Extension</key><string>$PROFILE_EXT</string>
  </dict>
</dict>
</plist>
PLIST

xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist "$options" \
  -exportPath "$RUNNER_TEMP/export" \
  -authenticationKeyPath "$ASC_KEY_PATH" \
  -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID"

printf '%s: uploaded %s\n' "$TOOL" "$version" >&2
